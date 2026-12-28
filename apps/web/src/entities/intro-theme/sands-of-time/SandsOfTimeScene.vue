<template>
  <div ref="root" class="sands-of-time-scene" aria-hidden="true">
    <div v-if="starting || ended" class="sands-of-time-scene__game-backdrop">
      <img src="./dunes.webp" alt="">
    </div>
    <template v-if="starting && !ended">
      <div v-if="useFilm" ref="screen" class="sands-of-time-scene__canvas">
        <video ref="film" muted playsinline preload="none" @ended="finish" @error="finish" />
      </div>
      <canvas v-else ref="canvas" class="sands-of-time-scene__canvas" @webglcontextlost="finish()" />
    </template>
    <div v-if="!ended" class="sands-of-time-scene__cover" :class="{ 'sands-of-time-scene__cover--away': playing }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'
import type { Baked } from './renderer'
import { DURATION, HANDOFF_SECONDS, PARTING, smooth } from './timing'
import filmUrl from './intro.mp4?no-inline'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const screen = useTemplateRef<HTMLElement>('screen')
const film = useTemplateRef<HTMLVideoElement>('film')
const useFilm = ref(false)
const starting = ref(false)
const playing = ref(false)
const ended = ref(false)
// Песок ещё не рассчитан — ждём не дольше, затем задание начинается без интро
const LOAD_MS = 4500
const FULL_FPS = 60
const WEAK_FPS = 30
// Ниже — устройство не успевает. Ровные 30 кадров телефон даёт и сам, в режиме энергосбережения
const SLOW_FPS = { desktop: 45, mobile: 24, weak: 22 }
// Один медленный отрезок бывает и у быстрых устройств: сборка шейдеров, подмена песка
const SLOW_SAMPLES = 2
const SAMPLE_MS = 500
const END_TOLERANCE_MS = 100
// Поворот телефона или полный экран до старта; адресная строка браузера меняет пропорции слабее
const ASPECT_TOLERANCE = 0.2
const RESIZE_PAUSE_MS = 250

type Prepared = { module: typeof import('./renderer'); baked: Baked; fine: Promise<Baked | null>; tier: ReturnType<typeof import('./renderer').deviceTier> }

let preparation = new AbortController()
let prepared: Promise<Prepared | null> | undefined
let preparedAspect = 1
let waiting: ResizeObserver | undefined
let resizePause = 0
let settle: (() => void) | undefined
let dispose: (() => void) | undefined
let observer: ResizeObserver | undefined
let isSupported = true
let frame = 0
let timeout = 0

function isReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

function hasWebGL2() {
  const context = document.createElement('canvas').getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!context
}

async function prepare(aspect: number, signal: AbortSignal): Promise<Prepared | null> {
  try {
    const module = await import('./renderer')
    const tier = module.deviceTier(window.innerWidth)
    const baked = await module.prepareGrains(aspect, signal)
    return baked && { module, baked, tier, fine: module.refineGrains(tier, aspect, signal) }
  } catch {
    return null
  }
}

// Скрытые от камеры песчинки не считаются, поэтому расчёт годится только для своих пропорций экрана
function ensurePrepared() {
  const { clientWidth, clientHeight } = root.value ?? document.documentElement
  const aspect = clientWidth / clientHeight || 1
  if (prepared && Math.abs(Math.log(aspect / preparedAspect)) < ASPECT_TOLERANCE) return prepared
  preparation.abort()
  preparation = new AbortController()
  preparedAspect = aspect
  prepared = prepare(aspect, preparation.signal)
  return prepared
}

function stopWaiting() {
  waiting?.disconnect()
  waiting = undefined
  clearTimeout(resizePause)
}

function handoff() {
  settle?.()
  settle = undefined
}

function finish() {
  if (ended.value) return
  ended.value = true
  stopWaiting()
  preparation.abort()
  prepared = undefined
  clearTimeout(timeout)
  cancelAnimationFrame(frame)
  observer?.disconnect()
  observer = undefined
  if (canvas.value) delete canvas.value.dataset.sandsEnd
  if (film.value) {
    film.value.pause()
    film.value.removeAttribute('src')
    film.value.load()
  }
  dispose?.()
  dispose = undefined
  if (playing.value) sound?.stop()
  handoff()
  emit('clean')
}

async function refine(renderer: { refine: (baked: Baked) => void }, fine: Prepared['fine']) {
  const baked = await fine
  if (baked && !ended.value) renderer.refine(baked)
}

function reveal(element: HTMLElement, seconds: number) {
  if (seconds >= HANDOFF_SECONDS) handoff()
  if (seconds >= PARTING.from) element.style.opacity = String(1 - smooth(PARTING.from, DURATION, seconds))
}

async function playFilm() {
  await nextTick()
  const video = film.value
  const layer = screen.value
  if (!video || !layer || ended.value || document.hidden) return finish()
  video.muted = true
  video.src = filmUrl
  try {
    await video.play()
  } catch {
    return finish()
  }
  if (ended.value) return
  playing.value = true
  sound?.playIntro?.()
  clearTimeout(timeout)
  timeout = window.setTimeout(finish, DURATION * 1000 + END_TOLERANCE_MS)
  const tick = () => {
    if (ended.value) return
    const seconds = video.currentTime
    if (seconds >= PARTING.from) {
      layer.dataset.sandsEnd = String(performance.now() + (DURATION - seconds) * 1000)
      reveal(layer, seconds)
    }
    frame = requestAnimationFrame(tick)
  }
  tick()
}

function run({ module, baked, tier, fine }: Prepared, element: HTMLCanvasElement) {
  const { createRenderer, REFINE_UNTIL } = module
  const { signal } = preparation
  const renderer = createRenderer(element, baked, tier)
  if (!renderer) return finish()
  dispose = renderer.dispose
  void refine(renderer, fine)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(renderer.resize)
    observer.observe(element)
  }
  renderer.draw(0)
  playing.value = true
  sound?.playIntro?.()
  const targetFps = tier === 'weak' ? WEAK_FPS : FULL_FPS
  const interval = 1000 / targetFps
  const started = performance.now()
  let last = started - interval
  let sampleStart = started
  let sampleFrames = 0
  let slowSamples = 0
  element.dataset.sandsEnd = String(started + DURATION * 1000)
  clearTimeout(timeout)
  timeout = window.setTimeout(finish, DURATION * 1000 + END_TOLERANCE_MS)

  function tick(now: number) {
    if (ended.value) return
    const seconds = Math.max(0, now - started) / 1000
    if (seconds >= DURATION) return finish()
    if (seconds > REFINE_UNTIL && !signal.aborted) preparation.abort()
    reveal(element, seconds)
    if (now - last >= interval - 1) {
      last = now - Math.max(0, (now - last) % interval)
      try {
        renderer!.draw(seconds)
        sampleFrames++
      } catch {
        return finish()
      }
    }
    if (now - sampleStart >= SAMPLE_MS) {
      slowSamples = (sampleFrames * 1000) / (now - sampleStart) < SLOW_FPS[tier] ? slowSamples + 1 : 0
      if (slowSamples >= SLOW_SAMPLES) {
        slowSamples = 0
        renderer!.reduceQuality()
        // Мелкий песок такому устройству уже не нужен, а его расчёт отнимает время у кадров
        preparation.abort()
      }
      sampleStart = now
      sampleFrames = 0
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}

async function begin() {
  try {
    stopWaiting()
    const [ready] = await Promise.all([ensurePrepared(), nextTick()])
    if (ended.value) return
    if (!ready || !canvas.value || document.hidden) return finish()
    run(ready, canvas.value)
  } catch {
    finish()
  }
}

function play() {
  if (ended.value || starting.value) return
  if (document.hidden || isReducedMotion() || !isSupported) return finish()
  return new Promise<void>((resolve) => {
    settle = resolve
    starting.value = true
    timeout = window.setTimeout(finish, LOAD_MS)
    if (useFilm.value) void playFilm()
    else void begin()
  })
}

function skipIfHidden() {
  if (document.hidden && starting.value) finish()
}

watch(() => active, (ready) => {
  if (ready && !starting.value) finish()
}, { immediate: true })
onMounted(() => {
  document.addEventListener('visibilitychange', skipIfHidden)
  if (ended.value || isReducedMotion()) return
  useFilm.value = !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.64001F"')
  if (useFilm.value) return
  isSupported = hasWebGL2()
  if (!isSupported) return
  void ensurePrepared()
  if (typeof ResizeObserver === 'undefined' || !root.value) return
  waiting = new ResizeObserver(() => {
    clearTimeout(resizePause)
    resizePause = window.setTimeout(ensurePrepared, RESIZE_PAUSE_MS)
  })
  waiting.observe(root.value)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  finish()
})
defineExpose({ play, skip: finish })
</script>

<style scoped lang="scss">
.sands-of-time-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #1b1917;

  &__cover,
  &__canvas,
  &__game-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  &__canvas:has(video),
  &__game-backdrop {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    background: linear-gradient(#031329 30%, #9a643d 70%, #271b19);
  }

  video,
  &__game-backdrop img {
    width: 100%;
    height: 100%;
    object-fit: cover;

    @container (max-aspect-ratio: 1) {
      height: 100cqw;
      mask-image: linear-gradient(transparent, #000 9% 91%, transparent);
    }
  }

  &__cover {
    background: #1b1917 url('./poster.webp') center / cover no-repeat;
    transition: opacity 0.35s ease;

    @container (max-aspect-ratio: 1) {
      background-image: url('./poster-portrait.webp');
    }

    &--away {
      opacity: 0;
    }
  }

  &__game-backdrop img {
    order: -1;
  }

  &__game-backdrop::before {
    position: absolute;
    inset: var(--sands-bar, 0px) 0 0;
    background: radial-gradient(ellipse 42% 38% at 50% 43%, rgb(3 19 41 / 0.58) 30%, transparent);
    content: '';
  }
}
</style>
