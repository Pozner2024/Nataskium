<template>
  <div class="matrix-scene" :class="{ 'matrix-scene--result': finished }" aria-hidden="true">
    <div
      v-if="!finished"
      class="matrix-scene__game-backdrop"
      :class="{ 'matrix-scene__game-backdrop--visible': backgroundVisible }"
    />
    <div v-if="!playing && !ended" class="matrix-scene__cover" />
    <canvas
      v-if="!ended"
      :key="attempt"
      ref="canvas"
      class="matrix-scene__canvas"
      :class="{ 'matrix-scene__canvas--waiting': !playing }"
      @webglcontextlost="onContextLost"
    />
    <div
      v-if="ended && !finished"
      class="matrix-scene__traces"
      :class="{ 'matrix-scene__traces--paused': !active }"
    >
      <span
        v-for="(trace, index) in traces"
        :key="index"
        :style="{ left: trace.x + '%', top: trace.y + '%', animationDelay: -trace.delay + 's', animationDuration: trace.duration + 's' }"
      >{{ trace.code }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'

const { sound, active, finished = false } = defineProps<{ sound: IntroSound | null; active: boolean; finished?: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const traces = [
  { x: 2, y: 13, delay: 0.6, duration: 4.7, code: '0\n1\nA\n0' },
  { x: 94, y: 21, delay: 2.4, duration: 5.2, code: '1\nF\n1\n0' },
  { x: 5, y: 54, delay: 1.8, duration: 3.8, code: '0\n1\n0\nA' },
  { x: 91, y: 64, delay: 0.4, duration: 5.4, code: '0\n1\nB' },
  { x: 16, y: 87, delay: 3.1, duration: 4.6, code: '1\nA\n0' },
  { x: 76, y: 82, delay: 1.9, duration: 3.7, code: '0\n1\n0' },
  { x: 13, y: 5, delay: 2.7, duration: 5.5, code: '0\nF\n0' },
  { x: 83, y: 6, delay: 0.7, duration: 4.4, code: '1\n0\n1' },
  { x: 8, y: 33, delay: 3.3, duration: 5.7, code: '0x\n1\n0' },
  { x: 89, y: 42, delay: 1.1, duration: 3.9, code: '>\n0\n1' },
  { x: 29, y: 8, delay: 2.1, duration: 4.2, code: 'E\n0' },
  { x: 69, y: 13, delay: 0.4, duration: 5.1, code: '1\n0' },
  { x: 34, y: 93, delay: 1.6, duration: 4.9, code: '0\nF' },
  { x: 61, y: 89, delay: 2.2, duration: 3.6, code: '1\n0' },
]
const playing = ref(false)
const ended = ref(false)
const backgroundVisible = ref(false)
const LOAD_TIMEOUT_MS = 3500
const HANDOFF_SECONDS = 6.2
const BACKDROP_REVEAL_SECONDS = 6.05
const MOBILE_FRAME_MS = 1000 / 30
const DESKTOP_FRAME_MS = 1000 / 45
const COMPACT_WIDTH_PX = 600
// Новый холст взамен того, чей контекст потерян
const attempt = ref(0)
type Module = typeof import('./renderer')
type Loaded = { element: HTMLCanvasElement; city: NonNullable<ReturnType<Module['createRenderer']>>; seconds: number }
let loading: Promise<Loaded | null> | undefined
let settle: (() => void) | undefined
let dispose: (() => void) | undefined
let observer: ResizeObserver | undefined
let frame = 0
let timeout = 0

function handoff() {
  settle?.()
  settle = undefined
}

function finish(natural = false) {
  if (ended.value) return
  ended.value = true
  backgroundVisible.value = true
  clearTimeout(timeout)
  cancelAnimationFrame(frame)
  observer?.disconnect()
  observer = undefined
  dispose?.()
  dispose = undefined
  if (canvas.value) canvas.value.width = canvas.value.height = 1
  if (playing.value && !natural) sound?.stop()
  handoff()
  emit('clean')
}

async function load(): Promise<Loaded | null> {
  const { createRenderer, DURATION } = await import('./renderer')
  const element = canvas.value
  if (ended.value || !element) return null
  const city = createRenderer(element)
  if (!city) return null
  dispose = city.dispose
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(city.resize)
    observer.observe(element)
  }
  city.rehearse()
  return { element, city, seconds: DURATION }
}

function prepare(): Promise<Loaded | null> {
  loading ??= load().catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return loading
}

// Телефон забрал видеокарту, пока открыт стартовый экран: обложка остаётся, play() подготовит сцену заново
function onContextLost({ target }: Event) {
  if (target !== canvas.value) return
  if (settle || playing.value) return finish()
  observer?.disconnect()
  observer = undefined
  dispose?.()
  dispose = undefined
  loading = undefined
  attempt.value++
}

async function begin() {
  try {
    const loaded = await prepare()
    if (ended.value) return
    if (!loaded) return finish()
    const { element, city, seconds } = loaded
    city.draw(0)
    playing.value = true
    sound?.playIntro?.()
    const start = performance.now()
    const frameMs = city.weak || element.clientWidth < COMPACT_WIDTH_PX || navigator.hardwareConcurrency <= 4
      ? MOBILE_FRAME_MS
      : DESKTOP_FRAME_MS
    let last = start - frameMs
    const duration = seconds * 1000
    clearTimeout(timeout)
    timeout = window.setTimeout(() => finish(true), duration)
    function tick(now: number) {
      const elapsed = (now - start) / 1000
      if (elapsed >= seconds) return finish(true)
      if (elapsed >= BACKDROP_REVEAL_SECONDS) backgroundVisible.value = true
      if (elapsed >= HANDOFF_SECONDS) {
        handoff()
        element.style.opacity = String(Math.max(0, (seconds - elapsed) / (seconds - HANDOFF_SECONDS)))
      }
      if (now - last >= frameMs - 1) {
        last = now
        try {
          city.draw(elapsed)
        } catch {
          return finish()
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  } catch {
    finish()
  }
}

function play() {
  if (!canvas.value || ended.value || playing.value || settle) return
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
  return new Promise<void>((resolve) => {
    settle = resolve
    timeout = window.setTimeout(finish, LOAD_TIMEOUT_MS)
    void begin()
  })
}

function skipIfHidden() {
  if (document.hidden && (settle || playing.value)) finish()
}

watch(() => active, (ready) => {
  if (ready && !playing.value) finish()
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
defineExpose({ play, skip: () => finish() })
</script>

<style scoped lang="scss">
.matrix-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: radial-gradient(ellipse at 50% 40%, #062c22, #020b09 75%);

  &--result {
    background: #020b09 url('./poster-portrait.webp') center / cover no-repeat;

    @media (orientation: landscape) {
      background-image: url('./poster.webp');
    }
  }

  &__cover,
  &__canvas,
  &__game-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Сцена готовится под обложкой, но лежит над ней
  &__canvas--waiting {
    visibility: hidden;
  }

  &__game-backdrop {
    // Кадр из того же цифрового города: проявляется под затухающей сценой,
    // поэтому во время игры не нужно продолжать рисовать WebGL.
    background:
      radial-gradient(ellipse at center, rgb(1 10 8 / 0.54) 10%, rgb(1 10 8 / 0.13) 85%),
      url('./game-bg-portrait.webp') center / cover no-repeat;
    opacity: 0;
    transition: opacity 0.75s ease-out;

    @media (orientation: landscape) {
      background-image:
        radial-gradient(ellipse at center, rgb(1 10 8 / 0.54) 10%, rgb(1 10 8 / 0.13) 85%),
        url('./game-bg.webp');
    }

    &--visible {
      opacity: 1;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  &__traces {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;

    span {
      position: absolute;
      display: block;
      color: #b7ffe0;
      font-family: ui-monospace, monospace;
      font-size: clamp(10px, 1.25vw, 16px);
      line-height: 1.38;
      letter-spacing: 0.06em;
      white-space: pre;
      text-shadow: 0 0 4px rgb(112 245 184 / 0.52);
      opacity: 0.12;

      &:nth-child(3n) {
        font-size: clamp(12px, 1.45vw, 19px);
      }

      @media (prefers-reduced-motion: no-preference) {
        animation: matrix-trace 4.5s ease-in-out infinite;
      }
    }

    &--paused span {
      animation-play-state: paused;
    }
  }

  &__cover {
    background: linear-gradient(transparent 46%, rgb(1 10 8 / 0.8)), url('./poster.webp') center / cover no-repeat;

    @media (orientation: portrait) {
      background-image: linear-gradient(transparent 46%, rgb(1 10 8 / 0.8)), url('./poster-portrait.webp');
    }
  }
}
@keyframes matrix-trace {
  0%, 18%, 100% { opacity: 0.05; }
  32%, 43% { opacity: 0.64; }
  58% { opacity: 0.32; }
  78% { opacity: 0.08; }
}
</style>
