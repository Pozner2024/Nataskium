<template>
  <div class="probability-scene" :class="`probability-scene--${tone}`" aria-hidden="true">
    <canvas ref="canvas" class="probability-scene__canvas" :class="{ 'probability-scene__canvas--ready': rendered }" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { IntroSound, IntroThemeTone } from '../types'
import { withTimeout } from '../withTimeout'

type Renderer = NonNullable<ReturnType<typeof import('./renderer')['createProbabilityRenderer']>>

const { tone, state = 'clean', sound = null } = defineProps<{
  tone: IntroThemeTone
  state?: 'clean' | 'assembled'
  sound?: IntroSound | null
}>()

const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const rendered = ref(false)

const ASSEMBLED_SECONDS = 3.8
const FRAME_INTERVAL_MS = 1000 / 30
let ready: Promise<void> = Promise.resolve()
let renderer: Renderer | null = null
let resizeObserver: ResizeObserver | null = null
let run: Promise<void> | null = null
let settle: (() => void) | null = null
let frame = 0
let duration = 0
let displayed = 0
let disposed = false

function draw(seconds: number) {
  displayed = seconds
  renderer?.draw(seconds)
}

function skip() {
  cancelAnimationFrame(frame)
  frame = 0
  draw(duration)
  settle?.()
  settle = null
  run = null
  emit('clean')
}

function onContextLost(event: Event) {
  event.preventDefault()
  renderer?.dispose()
  renderer = null
  rendered.value = false
  if (run) {
    sound?.stop()
    skip()
  }
}

// Кадры в скрытой вкладке не рисуются: без этого интро после возврата продолжилось бы с пропуском
function skipIfHidden() {
  if (!document.hidden || !run) return
  sound?.stop()
  skip()
}

async function start() {
  await ready
  if (disposed || !run) return
  if (!renderer || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    skip()
    return
  }

  const started = performance.now()
  let lastFrame = started
  draw(0)
  sound?.playIntro?.()

  function tick(now: number) {
    const seconds = (now - started) / 1000
    if (seconds >= duration) {
      skip()
      return
    }
    if (now - lastFrame >= FRAME_INTERVAL_MS) {
      lastFrame = now - (now - lastFrame) % FRAME_INTERVAL_MS
      draw(seconds)
    }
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

onMounted(() => {
  const element = canvas.value
  if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  element.addEventListener('webglcontextlost', onContextLost)
  document.addEventListener('visibilitychange', skipIfHidden)
  ready = (async () => {
    try {
      const { createProbabilityRenderer, PROBABILITY_INTRO_SECONDS } = await withTimeout(import('./renderer'))
      if (disposed) return
      duration = PROBABILITY_INTRO_SECONDS
      renderer = createProbabilityRenderer(element, tone)
      if (!renderer) return
      if (tone === 'dark') await renderer.ready
      if (disposed || !renderer) return
      renderer.resize()
      draw(state === 'assembled' ? ASSEMBLED_SECONDS : duration)
      rendered.value = true
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          renderer?.resize()
          draw(displayed)
        })
        resizeObserver.observe(element)
      }
    } catch {
      renderer?.dispose()
      renderer = null
      rendered.value = false
    }
  })()
})

onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
  document.removeEventListener('visibilitychange', skipIfHidden)
  canvas.value?.removeEventListener('webglcontextlost', onContextLost)
  renderer?.dispose()
  settle?.()
})

defineExpose({ play, skip })
</script>

<style scoped lang="scss">
.probability-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #101114 url('./posters/dark.webp') center / cover no-repeat;

  &--light {
    background: #f0efef url('./posters/light.webp') center / cover no-repeat;
  }
}

.probability-scene__canvas {
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;

  &--ready {
    opacity: 1;
  }
}
</style>
