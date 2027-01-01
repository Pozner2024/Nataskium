<template>
  <div class="nature-of-light-scene" :class="{ 'nature-of-light-scene--lit': lit }" aria-hidden="true">
    <canvas ref="canvas" class="nature-of-light-scene__canvas" :class="{ 'nature-of-light-scene__canvas--visible': rendered && !lit }" />
    <Transition name="nature-of-light-cover">
      <div v-if="!introStarted && !lit" class="nature-of-light-scene__poster" />
    </Transition>
    <RainbowLayer ref="rainbow" class="nature-of-light-scene__rainbow" :style="{ opacity: lit ? 1 : rainbowPart }" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound, IntroSoundName } from '../types'
import { withTimeout } from '../withTimeout'
import RainbowLayer from './RainbowLayer.vue'
import { rainbowOpacity } from './rainbow'

type RendererModule = typeof import('./renderer')
type Renderer = NonNullable<Awaited<ReturnType<RendererModule['createNatureOfLightRenderer']>>>

const { state = 'clean', sound = null, active = false } = defineProps<{
  state?: 'clean' | 'assembled'
  sound?: IntroSound | null
  active?: boolean
}>()

const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const rainbow = useTemplateRef<InstanceType<typeof RainbowLayer>>('rainbow')
const rendered = ref(false)
// На стартовом экране тот же спектральный кадр, что в каталоге; WebGL готовится под ним.
const introStarted = ref(false)
// Ледяной фон с радугой совпадает с последним кадром, поэтому холст можно убрать
const lit = ref(false)
const rainbowPart = ref(0)

const SPECTRUM_SECONDS = 3.25
// Длиннее перехода прозрачности холста в стилях
const RELEASE_DELAY_MS = 600

let scene: RendererModule | null = null
let renderer: Renderer | null = null
let setup: Promise<void> = Promise.resolve()
let resizeObserver: ResizeObserver | null = null
let run: Promise<void> | null = null
let settle: (() => void) | null = null
let releaseTimer: ReturnType<typeof setTimeout> | undefined
let frame = 0
let isDisposed = false
const preparation = new AbortController()

const isReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function release() {
  resizeObserver?.disconnect()
  resizeObserver = null
  renderer?.dispose()
  renderer = null
  rendered.value = false
}

// Светлый фон открывается под гаснущим холстом, затем видеокарта освобождается: в игре работает только CSS
function light() {
  if (lit.value) return
  lit.value = true
  preparation.abort()
  releaseTimer = setTimeout(release, RELEASE_DELAY_MS)
}

function finish() {
  cancelAnimationFrame(frame)
  light()
  settle?.()
  settle = null
  if (!run) return
  run = null
  emit('clean')
}

function skip() {
  if (run) sound?.stop()
  finish()
}

function onContextLost(event: Event) {
  event.preventDefault()
  preparation.abort()
  release()
  if (run) skip()
}

// Кадры в скрытой вкладке не рисуются: без этого интро после возврата продолжилось бы с пропуском
function skipIfHidden() {
  if (document.hidden && run) skip()
}

async function start() {
  // Подготовка сцены на слабом устройстве может затянуться: дольше предела после «Начать» игра не ждёт
  await withTimeout(setup).catch(() => {})
  if (isDisposed || !run) return
  if (!renderer || !scene || document.hidden) {
    skip()
    return
  }
  introStarted.value = true
  const { EVENTS, NATURE_OF_LIGHT_SECONDS } = scene
  const cues: [number, IntroSoundName][] = [
    [EVENTS.beam, 'lightBeam'], [EVENTS.mirror, 'lightMirror'], [EVENTS.prismIn, 'lightPrism'],
    [EVENTS.prismOut, 'lightSpectrum'], [EVENTS.lensIn, 'lightMerge'], [EVENTS.glow, 'lightBloom'],
  ]
  let nextCue = 0
  const started = performance.now()

  function tick(now: number) {
    const seconds = Math.max(0, now - started) / 1000
    for (let cue = cues[nextCue]; cue && cue[0] <= seconds; cue = cues[++nextCue]) sound?.play(cue[1])
    // Звук разлившегося света доигрывает уже за карточкой
    if (seconds >= NATURE_OF_LIGHT_SECONDS) {
      finish()
      return
    }
    renderer?.render(seconds)
    rainbowPart.value = rainbowOpacity(seconds)
    frame = requestAnimationFrame(tick)
  }

  frame = requestAnimationFrame(tick)
}

function play(): Promise<void> {
  if (run) return run
  const done = new Promise<void>((resolve) => (settle = resolve))
  run = done
  void start()
  return done
}

// Смена вопроса: свет снова сходится в белый луч и раскрывается с другой стороны
function advance() {
  if (!lit.value) return
  const isInstant = document.hidden || isReducedMotion()
  const direction = rainbow.value?.swap(isInstant)
  if (!isInstant) sound?.play(direction === -1 ? 'lightForward' : 'lightBack')
}

// Игра началась без интро (reduced motion, «Пропустить» на старте, страница без заставки)
watch(() => active, (enabled) => {
  if (enabled && !run) light()
}, { immediate: true })

onMounted(() => {
  const element = canvas.value
  if (!element || lit.value) return
  if (isReducedMotion()) return
  element.addEventListener('webglcontextlost', onContextLost)
  document.addEventListener('visibilitychange', skipIfHidden)
  setup = (async () => {
    try {
      scene = await withTimeout(import('./renderer'))
      if (isDisposed || lit.value) return
      const created = await scene.createNatureOfLightRenderer(element, state === 'assembled' ? SPECTRUM_SECONDS : 0, preparation.signal)
      if (isDisposed || lit.value) {
        created?.dispose()
        return
      }
      renderer = created
      if (!renderer) return
      rendered.value = true
      if (typeof ResizeObserver === 'undefined') return
      resizeObserver = new ResizeObserver(() => renderer?.resize())
      resizeObserver.observe(element)
    } catch {
      release()
    }
  })()
})

onBeforeUnmount(() => {
  isDisposed = true
  preparation.abort()
  if (run) sound?.stop()
  cancelAnimationFrame(frame)
  clearTimeout(releaseTimer)
  document.removeEventListener('visibilitychange', skipIfHidden)
  canvas.value?.removeEventListener('webglcontextlost', onContextLost)
  release()
  settle?.()
})

defineExpose({ play, skip, advance })
</script>

<style scoped lang="scss">
.nature-of-light-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  container-type: size;
  background: #a8c7d9;

  // Как последний кадр сцены (стена в FINISH_FRAGMENT, shaders.ts): холст снимается незаметно
  &--lit {
    background:
      radial-gradient(ellipse 52% 25% at 15% 11%, rgb(255 255 255 / 0.52), rgb(255 255 255 / 0)),
      radial-gradient(ellipse 45% 28% at 86% 87%, rgb(255 255 255 / 0.34), rgb(255 255 255 / 0)),
      radial-gradient(ellipse 70.71% 70.71% at center, #eaf5fb, #aecddd);
  }
}

.nature-of-light-scene__poster {
  position: absolute;
  inset: 0;
  background: url('./poster.webp') center / cover no-repeat;

  // По форме окна игры, а не экрана: на вертикальном планшете оно 4:3
  @container (orientation: portrait) {
    background-image: url('./poster-portrait.webp');
  }
}

// Обложка растворяется поверх подготовленного вступительного кадра, а не прогружается после нажатия.
.nature-of-light-cover-leave-active {
  transition: opacity .18s ease;
}

.nature-of-light-cover-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .nature-of-light-cover-leave-active { transition: none; }
}

.nature-of-light-scene__canvas {
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 0.45s ease;

  &--visible {
    opacity: 1;
  }
}

// Кадр интро и радуга идут по одним часам, переход нужен только при «Пропустить»
.nature-of-light-scene--lit .nature-of-light-scene__rainbow {
  transition: opacity 0.45s ease;
}
</style>
