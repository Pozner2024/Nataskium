<template>
  <div class="universe-scene" aria-hidden="true">
    <div
      v-if="started || ended"
      class="universe-scene__galaxy"
      :class="{ 'universe-scene__galaxy--active': ended && active }"
    />
    <div v-if="!ended && !started" class="universe-scene__cover" />
    <canvas v-if="!ended" :key="attempt" ref="canvas" class="universe-scene__canvas" @webglcontextlost="onContextLost" />
    <div v-if="ended && active" ref="starField" class="universe-scene__stars">
      <i
        v-for="([x, y], i) in stars"
        :key="i"
        :style="{ left: x + '%', top: y + '%', animationDelay: -i * 1.37 + 's' }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const starField = useTemplateRef<HTMLDivElement>('starField')
const ended = ref(false)
const started = ref(false)
const stars = [
  [5, 16], [18, 8], [46, 11], [72, 6], [91, 18], [97, 39], [8, 41],
  [17, 61], [4, 82], [26, 91], [43, 82], [55, 96], [75, 79], [89, 92], [94, 65],
]
// Alternate between different edges, never draw attention to the task's center.
const answerStars = [0, 4, 8, 11, 3, 13, 1, 14, 9, 10, 2, 12]
let answerStarIndex = 0
let answerPulse: Animation | undefined

function answer() {
  if (!ended.value || !active || document.hidden ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const star = starField.value?.children.item(answerStars[answerStarIndex] ?? 0)
  if (!star || typeof star.animate !== 'function') return
  answerStarIndex = (answerStarIndex + 1) % answerStars.length
  answerPulse?.cancel()
  answerPulse = star.animate([
    { transform: 'scale(1)', opacity: 0.35 },
    { transform: 'scale(1.7)', opacity: 0.95, offset: 0.25 },
    { transform: 'scale(1)', opacity: 0.35 },
  ], { duration: 760, easing: 'ease-in-out' })
}

watch(() => active, (playing) => {
  if (!playing) answerPulse?.cancel()
})
onBeforeUnmount(() => answerPulse?.cancel())

const LOAD_TIMEOUT = 3000
const COVER_FADE = 0.32
// Новый холст взамен того, чей контекст потерян
const attempt = ref(0)
type Module = typeof import('./renderer')
type Loaded = { element: HTMLCanvasElement; scene: NonNullable<ReturnType<Module['createRenderer']>>; duration: number; freezeAt: number }
let loading: Promise<Loaded | null> | undefined
let dispose: (() => void) | undefined
const FRAME_MS = 1000 / 60
let frame = 0
let timeout = 0
let observer: ResizeObserver | undefined
// Панель браузера меняет размер холста. Смена размера стирает кадр, поэтому ждёт отрисовки следующего
let isStale = false
let resolvePlay: (() => void) | undefined

function finish() {
  if (ended.value) return
  ended.value = true
  cancelAnimationFrame(frame)
  clearTimeout(timeout)
  observer?.disconnect()
  observer = undefined
  dispose?.()
  dispose = undefined
  if (canvas.value) {
    canvas.value.style.opacity = '0'
    canvas.value.width = canvas.value.height = 1
  }
  if (resolvePlay) sound?.stop()
  resolvePlay?.()
  resolvePlay = undefined
  emit('clean')
}

async function load(): Promise<Loaded | null> {
  const { createRenderer, DURATION, FREEZE_AT } = await import('./renderer')
  const element = canvas.value
  if (ended.value || !element) return null
  const scene = createRenderer(element)
  if (!scene) return null
  dispose = scene.dispose
  await scene.ready
  if (ended.value || canvas.value !== element) return null
  scene.resize()
  scene.rehearse()
  return { element, scene, duration: DURATION, freezeAt: FREEZE_AT }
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
  if (resolvePlay) return finish()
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
    const { element, scene, duration, freezeAt } = loaded
    started.value = true
    clearTimeout(timeout)
    timeout = window.setTimeout(finish, duration * 1000 + 500)
    scene.resize()
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => { isStale = true })
      observer.observe(element)
    }
    sound?.playIntro?.()
    const start = performance.now()
    let last = start - FRAME_MS
    function tick(now: number) {
      const elapsed = (now - start) / 1000
      if (elapsed >= freezeAt) {
        clearTimeout(timeout)
        timeout = window.setTimeout(finish, Math.max(0, duration - elapsed) * 1000)
        observer?.disconnect()
        element.style.transition = 'opacity ' + (duration - freezeAt) + 's ease'
        element.style.opacity = '0'
        return
      }
      if (now - last >= FRAME_MS - 1) {
        last = now
        try {
          if (isStale) {
            isStale = false
            scene.resize()
          }
          scene.draw(elapsed)
        } catch {
          return finish()
        }
        element.style.opacity = String(Math.min(1, elapsed / COVER_FADE))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  } catch {
    finish()
  }
}

function play() {
  if (!canvas.value || ended.value || resolvePlay) return
  return new Promise<void>((resolve) => {
    resolvePlay = resolve
    timeout = window.setTimeout(finish, LOAD_TIMEOUT)
    void begin()
  })
}

function skipIfHidden() {
  if (document.hidden && resolvePlay) finish()
}

watch(() => active, (playing) => {
  if (playing) finish()
}, { immediate: true })
onMounted(() => {
  document.addEventListener('visibilitychange', skipIfHidden)
  if (ended.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // Не вышло заранее — play() попробует ещё раз
  prepare().catch(() => {})
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', skipIfHidden)
  finish()
})
defineExpose({ play, skip: finish, answer })
</script>

<style scoped lang="scss">
.universe-scene {
  container-type: size;
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: radial-gradient(ellipse at 12% 0%, #142442, transparent 62%),
    radial-gradient(ellipse at 90% 100%, #151932, transparent 58%), #040917;

  &__galaxy,
  &__stars,
  &__cover,
  &__canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  &__cover {
    background: #080f1c url('./cover-stars.webp') center / cover no-repeat;
  }

  &__galaxy {
    background: url('./portrait.webp') center 30% / cover no-repeat;

    // Fade in only over the finished intro, preserving its last-frame transition.
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background: radial-gradient(ellipse at 50% 36%, rgb(4 9 23 / 0.48), transparent 80%);
      opacity: 0;
      transition: opacity 400ms ease;

      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }

    &--active::after {
      opacity: 1;
    }

    @container (aspect-ratio >= 3/4) {
      background-image: url('./square.webp');

      &::after {
        background: radial-gradient(ellipse at 45% 50%, rgb(4 9 23 / 0.3), transparent 75%);
      }
    }

    @container (aspect-ratio >= 4/3) {
      background-image: url('./landscape.webp');
      background-position: right 30%;

      &::after {
        background: radial-gradient(ellipse at 44% 50%, rgb(4 9 23 / 0.32), transparent 62%);
      }
    }
  }

  &__stars i {
    position: absolute;
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: #e4f2ff;
    box-shadow: 0 0 4px 1px #8acbff;
    opacity: 0.35;

    @media (prefers-reduced-motion: no-preference) {
      animation: universe-twinkle 4.7s ease-in-out infinite;

      &:nth-child(3n) {
        animation-duration: 6.3s;
      }

      &:nth-child(3n + 1) {
        animation-duration: 5.2s;
      }
    }
  }

  &__canvas {
    opacity: 0;
  }
}

@keyframes universe-twinkle {
  0%, 100% { opacity: 0.12; }
  46% { opacity: 0.82; }
  72% { opacity: 0.26; }
}
</style>
