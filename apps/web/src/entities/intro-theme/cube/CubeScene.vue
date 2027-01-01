<template>
  <div class="cube-scene" aria-hidden="true">
    <div v-if="starting || ended" class="cube-scene__game-backdrop" />
    <canvas v-if="!ended" :key="attempt" ref="canvas" class="cube-scene__canvas" @webglcontextlost="onContextLost" />
    <div v-if="!playing && !ended" class="cube-scene__cover" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const starting = ref(false)
const playing = ref(false)
const ended = ref(false)
// Новый холст взамен того, чей контекст потерян
const attempt = ref(0)
const LOAD_MS = 3500
const BACKDROP_FADE_SECONDS = 0.22
const SAMPLE_MS = 900
type Loaded = { element: HTMLCanvasElement; cube: NonNullable<ReturnType<CubeModule['createRenderer']>>; duration: number; handoffSeconds: number }
type CubeModule = typeof import('./renderer')
let loading: Promise<Loaded | null> | undefined
let settle: (() => void) | undefined
let dispose: (() => void) | undefined
let observer: ResizeObserver | undefined
// Панель браузера меняет размер холста. Смена размера стирает кадр, поэтому ждёт отрисовки следующего
let isStale = false
let frame = 0
let timeout = 0

function handoff() {
  settle?.()
  settle = undefined
}

function finish() {
  if (ended.value) return
  ended.value = true
  clearTimeout(timeout)
  cancelAnimationFrame(frame)
  observer?.disconnect()
  observer = undefined
  if (canvas.value) delete canvas.value.dataset.cubeEnd
  dispose?.()
  dispose = undefined
  loading = undefined
  if (playing.value) sound?.stop()
  handoff()
  emit('clean')
}

// Телефон забрал видеокарту, пока открыт стартовый экран: обложка остаётся, play() подготовит сцену заново
function onContextLost({ target }: Event) {
  if (target !== canvas.value) return
  if (starting.value) return finish()
  observer?.disconnect()
  observer = undefined
  dispose?.()
  dispose = undefined
  loading = undefined
  attempt.value++
}

async function load(): Promise<Loaded | null> {
  const { createRenderer, DURATION, HANDOFF_SECONDS } = await import('./renderer')
  const element = canvas.value
  if (ended.value || !element) return null
  const cube = createRenderer(element)
  if (!cube) return null
  dispose = cube.dispose
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => { isStale = true })
    observer.observe(element)
  }
  return { element, cube, duration: DURATION, handoffSeconds: HANDOFF_SECONDS }
}

// Под обложкой: иначе видеокарта готовит сцену уже после «Начать», и первый кадр замирает
function prepare(): Promise<Loaded | null> {
  loading ??= load().catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return loading
}

function fit(cube: Loaded['cube']): boolean {
  if (!isStale) return false
  isStale = false
  cube.resize()
  return true
}

async function begin() {
  try {
    const loaded = await prepare()
    if (ended.value) return
    if (!loaded || document.hidden) return finish()
    const { element, cube, duration, handoffSeconds } = loaded
    fit(cube)
    cube.draw(0)
    playing.value = true
    sound?.playIntro?.()
    const started = performance.now()
    const targetFps = cube.targetFps
    const interval = 1000 / targetFps
    let last = started - interval
    let sampleStart = started
    let sampleFrames = 0
    let wasResized = false
    element.dataset.cubeEnd = String(started + duration * 1000)
    clearTimeout(timeout)
    timeout = window.setTimeout(finish, duration * 1000 + 100)
    function tick(now: number) {
      if (ended.value) return
      const t = (now - started) / 1000
      if (t >= duration) return finish()
      if (t >= handoffSeconds) handoff()
      if (t >= duration - BACKDROP_FADE_SECONDS) {
        element.style.opacity = String(Math.max(0, (duration - t) / BACKDROP_FADE_SECONDS))
      }
      if (now - last >= interval - 1) {
        last = Math.max(last + interval, now - interval)
        try {
          if (fit(cube)) wasResized = true
          cube.draw(t)
          sampleFrames++
        } catch {
          return finish()
        }
      }
      if (now - sampleStart >= SAMPLE_MS) {
        // Подстраиваем только разрешение, не меняя темп и длительность. Заминка от смены размера — не вина видеокарты
        if (!wasResized && sampleFrames / ((now - sampleStart) / 1000) < targetFps * 0.8) {
          cube.reduceResolution()
          // Новый размер стирает холст: кадр рисуется заново, иначе экран мигнёт
          cube.draw(t)
        }
        sampleStart = now
        sampleFrames = 0
        wasResized = false
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  } catch {
    finish()
  }
}

function play() {
  if (ended.value || starting.value) return
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
  return new Promise<void>((resolve) => {
    settle = resolve
    starting.value = true
    timeout = window.setTimeout(finish, LOAD_MS)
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
  if (ended.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // Не вышло заранее — play() попробует ещё раз
  prepare().catch(() => {})
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  finish()
})
defineExpose({ play, skip: finish })
</script>

<style scoped lang="scss">
.cube-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #020610;

  &__cover,
  &__canvas,
  &__game-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  &__cover {
    background: #020610 url('./poster.webp') center / cover no-repeat;

    @media (orientation: portrait) {
      background-image: url('./poster-portrait.webp');
    }
  }

  // Последний кадр утверждённого шейдера, без WebGL/RAF во время задания и на результатах.
  &__game-backdrop {
    background:
      radial-gradient(ellipse at 50% 34%, rgb(2 6 16 / 0.3), rgb(2 6 16 / 0.04) 74%),
      #020610 url('./game-bg.webp') center / cover no-repeat;

    @media (orientation: portrait) {
      background-image:
        radial-gradient(ellipse at 50% 28%, rgb(2 6 16 / 0.3), rgb(2 6 16 / 0.04) 74%),
        url('./game-bg-portrait.webp');
    }
  }
}
</style>
