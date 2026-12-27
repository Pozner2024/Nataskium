<template>
  <div class="cube-scene" aria-hidden="true">
    <div v-if="starting || ended" class="cube-scene__game-backdrop" />
    <canvas v-if="starting && !ended" ref="canvas" class="cube-scene__canvas" @webglcontextlost="finish()" />
    <div v-if="!playing && !ended" class="cube-scene__cover" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const starting = ref(false)
const playing = ref(false)
const ended = ref(false)
const LOAD_MS = 3500
const MOBILE_WIDTH = 600
const MOBILE_FPS = 30
const DESKTOP_FPS = 60
const LOW_CORE_COUNT = 4
const BACKDROP_FADE_SECONDS = 0.22
const SAMPLE_MS = 900
let settle: (() => void) | undefined
let dispose: (() => void) | undefined
let observer: ResizeObserver | undefined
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
  if (playing.value) sound?.stop()
  handoff()
  emit('clean')
}

async function begin() {
  try {
    await nextTick()
    const element = canvas.value
    const { createRenderer, DURATION, HANDOFF_SECONDS } = await import('./renderer')
    if (ended.value) return
    if (!element || document.hidden) return finish()
    const cube = createRenderer(element)
    if (!cube) return finish()
    dispose = cube.dispose
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(cube.resize)
      observer.observe(element)
    }
    cube.draw(0)
    playing.value = true
    sound?.playIntro?.()
    const started = performance.now()
    const targetFps = element.clientWidth < MOBILE_WIDTH || navigator.hardwareConcurrency <= LOW_CORE_COUNT ? MOBILE_FPS : DESKTOP_FPS
    const interval = 1000 / targetFps
    let last = started - interval
    let sampleStart = started
    let sampleFrames = 0
    element.dataset.cubeEnd = String(started + DURATION * 1000)
    clearTimeout(timeout)
    timeout = window.setTimeout(finish, DURATION * 1000 + 100)
    function tick(now: number) {
      if (ended.value) return
      const t = (now - started) / 1000
      if (t >= DURATION) return finish()
      if (t >= HANDOFF_SECONDS) handoff()
      if (t >= DURATION - BACKDROP_FADE_SECONDS) {
        element!.style.opacity = String(Math.max(0, (DURATION - t) / BACKDROP_FADE_SECONDS))
      }
      if (now - last >= interval - 1) {
        const elapsed = now - last
        last = now - Math.max(0, elapsed % interval)
        try {
          cube!.draw(t)
          sampleFrames++
        } catch {
          return finish()
        }
      }
      if (now - sampleStart >= SAMPLE_MS) {
        // Подстраиваем только разрешение, не меняя темп и длительность.
        if (sampleFrames / ((now - sampleStart) / 1000) < targetFps * 0.8) cube!.reduceResolution()
        sampleStart = now
        sampleFrames = 0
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
onMounted(() => document.addEventListener('visibilitychange', skipIfHidden))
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
