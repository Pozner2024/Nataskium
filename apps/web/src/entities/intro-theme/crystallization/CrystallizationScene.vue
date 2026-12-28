<template>
  <div class="crystallization-scene" aria-hidden="true">
    <div v-if="starting || ended" class="crystallization-scene__game-backdrop" />
    <canvas v-if="starting && !ended" ref="canvas" class="crystallization-scene__canvas" @webglcontextlost="finish()" />
    <div v-if="!ended" class="crystallization-scene__cover" :class="{ 'crystallization-scene__cover--away': playing }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'
import type { Pictures } from './renderer'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const starting = ref(false)
const playing = ref(false)
const ended = ref(false)
// Картинки или шейдеры ещё не готовы — ждём не дольше, затем задание начинается без интро
const LOAD_MS = 4500
const FULL_FPS = 60
const WEAK_FPS = 30
// Ниже — устройство не успевает. Ровные 30 кадров телефон даёт и сам, в режиме энергосбережения
const SLOW_FPS = { desktop: 45, mobile: 24, weak: 22 }
// Ниже даже на самом малом размере — смотреть на рывки незачем, начинается задание
const HOPELESS_FPS = 12
// Один медленный отрезок бывает и у быстрых устройств
const SLOW_SAMPLES = 2
const SAMPLE_MS = 500
const BACKDROP_FADE_SECONDS = 0.2
const END_TOLERANCE_MS = 100

type Module = typeof import('./renderer')
type Prepared = { module: Module; pictures: Pictures }
type Renderer = NonNullable<Awaited<ReturnType<Module['createRenderer']>>>

const loading = new AbortController()
let prepared: Promise<Prepared | null> | undefined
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

async function prepare(): Promise<Prepared | null> {
  try {
    const module = await import('./renderer')
    return { module, pictures: await module.loadPictures() }
  } catch {
    return null
  }
}

function handoff() {
  settle?.()
  settle = undefined
}

function finish() {
  if (ended.value) return
  ended.value = true
  loading.abort()
  prepared = undefined
  clearTimeout(timeout)
  cancelAnimationFrame(frame)
  observer?.disconnect()
  observer = undefined
  if (canvas.value) delete canvas.value.dataset.crystalEnd
  dispose?.()
  dispose = undefined
  if (playing.value) sound?.stop()
  handoff()
  emit('clean')
}

function run({ DURATION, HANDOFF_SECONDS }: Module, renderer: Renderer, tier: keyof typeof SLOW_FPS, element: HTMLCanvasElement) {
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(renderer.resize)
    observer.observe(element)
  }
  renderer.draw(0)
  playing.value = true
  sound?.playIntro?.()
  const interval = 1000 / (tier === 'weak' ? WEAK_FPS : FULL_FPS)
  const started = performance.now()
  let last = started - interval
  let sampleStart = started
  let sampleFrames = 0
  let slowSamples = 0
  element.dataset.crystalEnd = String(started + DURATION * 1000)
  clearTimeout(timeout)
  timeout = window.setTimeout(finish, DURATION * 1000 + END_TOLERANCE_MS)

  function tick(now: number) {
    if (ended.value) return
    const seconds = Math.max(0, now - started) / 1000
    if (seconds >= DURATION) return finish()
    if (seconds >= HANDOFF_SECONDS) handoff()
    if (seconds >= DURATION - BACKDROP_FADE_SECONDS) element.style.opacity = String((DURATION - seconds) / BACKDROP_FADE_SECONDS)
    if (now - last >= interval - 1) {
      last = now - Math.max(0, (now - last) % interval)
      try {
        renderer.draw(seconds)
        sampleFrames++
      } catch {
        return finish()
      }
    }
    if (now - sampleStart >= SAMPLE_MS) {
      const fps = (sampleFrames * 1000) / (now - sampleStart)
      slowSamples = fps < SLOW_FPS[tier] ? slowSamples + 1 : 0
      if (slowSamples >= SLOW_SAMPLES) {
        slowSamples = 0
        if (!renderer.reduceQuality() && fps < HOPELESS_FPS) return finish()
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
    const [ready] = await Promise.all([prepared, nextTick()])
    if (ended.value) return
    const element = canvas.value
    if (!ready || !element || document.hidden) return finish()
    const tier = ready.module.deviceTier(Math.min(window.innerWidth, window.innerHeight))
    const renderer = await ready.module.createRenderer(element, ready.pictures, tier, loading.signal)
    // Пропуск, пока собирались шейдеры
    if (ended.value) return renderer?.dispose()
    if (!renderer) return finish()
    dispose = renderer.dispose
    const isFast = await renderer.warmUp()
    if (ended.value) return
    if (!isFast) return finish()
    run(ready.module, renderer, tier, element)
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
    prepared ??= prepare()
    void begin()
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
  isSupported = hasWebGL2()
  if (isSupported) prepared = prepare()
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  finish()
})
defineExpose({ play, skip: finish })
</script>

<style scoped lang="scss">
.crystallization-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #0b0f1a;

  &__cover,
  &__canvas,
  &__game-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  &__cover {
    background: #0b0f1a url('./poster.webp') center / cover no-repeat;
    transition: opacity 0.35s ease;

    @container (max-aspect-ratio: 1) {
      background-image: url('./poster-portrait.webp');
    }

    &--away {
      opacity: 0;
    }
  }

  // Последний кадр интро: кадрирование то же, что у gameWindow в view.ts
  &__game-backdrop {
    background: #0b0f1a url('./game-bg.webp') center / cover no-repeat;

    @container (max-aspect-ratio: 1) {
      background-image: url('./game-bg-portrait.webp');
    }
  }
}
</style>
