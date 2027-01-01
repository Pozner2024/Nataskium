<template>
  <div class="stereometry-scene" aria-hidden="true">
    <canvas
      :key="attempt"
      ref="canvas"
      class="stereometry-scene__canvas"
      :class="{ 'stereometry-scene__canvas--ready': rendered }"
      @webglcontextlost="onContextLost"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound } from '../types'
import { withTimeout } from '../withTimeout'
import { STEREOMETRY_SWAP_MS } from './entrance'

type CityModule = typeof import('./renderer')
type Renderer = NonNullable<ReturnType<CityModule['createStereometryRenderer']>>
const { state = 'clean', sound = null, active = false, finished = false, totalStops = 1 } = defineProps<{
  state?: 'clean' | 'assembled'
  sound?: IntroSound | null
  active?: boolean
  finished?: boolean
  totalStops?: number
}>()

const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const rendered = ref(false)
// Новый холст взамен того, чей контекст потерян
const attempt = ref(0)

const FRAME_INTERVAL = 1000 / 30
const IDLE_REPEAT_MS = 18_000
const ORIGINAL_DOLLY_OFFSET = 6.3
const MAX_STREET_DISTANCE = 108
const MAX_JUMP_DISTANCE = 10.75
const MAX_STREET_ITEMS = 50
const LAST_IDLE_POSITION = 11.4
let city: CityModule | null = null
let renderer: Renderer | null = null
let observer: ResizeObserver | null = null
let motion: MediaQueryList | null = null
let setup = Promise.resolve()
let animationFrame = 0
let idleAnimating = false
let idleTimer: ReturnType<typeof setTimeout> | null = null
let run: Promise<void> | null = null
let settle: (() => void) | null = null
let disposed = false
// Сцена готова и ждёт под обложкой на первом кадре
let isWaiting = false
let isLost = false
let ascending = false
let question = 0
let streetPosition = 0

function stopCount() {
  return Math.max(1, Math.min(MAX_STREET_ITEMS, totalStops))
}

function stopFor(index: number) {
  const moves = stopCount() - 1
  if (moves === 0) return 0
  return index * Math.min(MAX_JUMP_DISTANCE, MAX_STREET_DISTANCE / moves)
}

function render(time: number, waiting = 0, dolly = 0) {
  renderer?.render(time, waiting, 1, dolly)
}

function renderStreet(waiting = 0) {
  if (!city) return
  const atStart = streetPosition === 0
  render(atStart ? city.CITY_INTRO_SECONDS : city.CITY_ADVANCE_END, waiting,
    atStart ? 0 : streetPosition - ORIGINAL_DOLLY_OFFSET)
}

function renderAscent(time: number) {
  render(time, 0, streetPosition - ORIGINAL_DOLLY_OFFSET)
}

function cancelFrame() {
  cancelAnimationFrame(animationFrame)
  animationFrame = 0
  idleAnimating = false
}

function clearIdle() {
  if (idleTimer !== null) clearTimeout(idleTimer)
  idleTimer = null
}

function animate(duration: number, draw: (elapsed: number) => void, finish: () => void) {
  cancelFrame()
  const started = performance.now()
  let previous = started - FRAME_INTERVAL

  function tick(now: number) {
    animationFrame = 0
    const elapsed = now - started
    if (elapsed >= duration) {
      draw(duration)
      finish()
      return
    }
    if (now - previous >= FRAME_INTERVAL) {
      previous = now - (now - previous) % FRAME_INTERVAL
      draw(elapsed)
    }
    animationFrame = requestAnimationFrame(tick)
  }

  animationFrame = requestAnimationFrame(tick)
}

function skip() {
  isWaiting = false
  cancelFrame()
  clearIdle()
  if (city) render(city.CITY_INTRO_SECONDS)
  if (run) sound?.stop()
  settle?.()
  settle = null
  run = null
  emit('clean')
}

function skipIfHidden() {
  if (!document.hidden) {
    if (isWaiting) return
    if (finished && ascending && city) renderAscent(city.CITY_ASCENT_END)
    else {
      renderStreet()
      scheduleIdle()
    }
    return
  }
  clearIdle()
  if (ascending) sound?.stop()
  if (run) {
    sound?.stop()
    skip()
  } else {
    cancelFrame()
    if (!ascending) streetPosition = stopFor(question)
  }
}

function onContextLost(event: Event) {
  event.preventDefault()
  if (disposed || event.target !== canvas.value) return
  renderer?.dispose()
  renderer = null
  rendered.value = false
  clearIdle()
  cancelFrame()
  if (isWaiting) {
    // Телефон забрал видеокарту, пока открыт стартовый экран: сцена соберётся заново к началу интро
    observer?.disconnect()
    observer = null
    isLost = true
    attempt.value++
    return
  }
  if (run) {
    sound?.stop()
    skip()
  }
}

function prepare() {
  if (!isLost) return setup
  isLost = false
  setup = build()
  return setup
}

async function start() {
  await prepare()
  if (!run || disposed) return
  if (!renderer || !city || motion?.matches || document.hidden) {
    skip()
    return
  }
  const duration = city.CITY_INTRO_SECONDS * 1000
  render(0)
  sound?.playIntro?.()
  animate(duration, (elapsed) => render(elapsed / 1000), skip)
}

function play(): Promise<void> {
  if (run) return run
  run = new Promise<void>((resolve) => (settle = resolve))
  isWaiting = false
  void start()
  return run
}

function scheduleIdle(delay?: number) {
  clearIdle()
  if (!city || !renderer || !active || finished || run || animationFrame || motion?.matches || document.hidden) return
  // The original idle cubes are behind the camera after these stops.
  if (streetPosition > LAST_IDLE_POSITION) return
  const { CITY_IDLE_DELAY, CITY_IDLE_END } = city
  idleTimer = setTimeout(() => {
    idleTimer = null
    if (!active || finished || run || animationFrame || motion?.matches || document.hidden) return
    const length = (CITY_IDLE_END - CITY_IDLE_DELAY) * 1000
    animate(length, (elapsed) => renderStreet(CITY_IDLE_DELAY + elapsed / 1000), () => {
      idleAnimating = false
      scheduleIdle(IDLE_REPEAT_MS - length)
    })
    idleAnimating = true
  }, delay ?? CITY_IDLE_DELAY * 1000)
}

function interact() {
  if (!city || !active || finished || run) return
  if (idleAnimating) {
    // When a cube is turning, answer interaction restores the still composition.
    cancelFrame()
    renderStreet()
  }
  scheduleIdle()
}

function advance(index?: number) {
  if (!city || !renderer || !active || finished || motion?.matches) return
  const next = Math.max(0, Math.min(stopCount() - 1, index ?? question + 1))
  if (next === question) return

  question = next
  const from = streetPosition
  const target = stopFor(question)
  clearIdle()
  if (document.hidden) {
    streetPosition = target
    return
  }

  animate(STEREOMETRY_SWAP_MS, (elapsed) => {
    const progress = elapsed / STEREOMETRY_SWAP_MS
    const eased = progress * progress * (3 - 2 * progress)
    streetPosition = from + (target - from) * eased
    renderStreet()
  }, scheduleIdle)
}

async function ascend() {
  await prepare()
  if (disposed || !finished || !city || !renderer || ascending) return
  ascending = true
  clearIdle()
  cancelFrame()
  const { CITY_ASCENT_END, CITY_ASCENT_START } = city
  if (motion?.matches || document.hidden) {
    renderAscent(CITY_ASCENT_END)
    return
  }
  streetPosition = stopFor(question)
  renderAscent(CITY_ASCENT_START)
  sound?.play('ascent')
  animate((CITY_ASCENT_END - CITY_ASCENT_START) * 1000, (elapsed) => renderAscent(CITY_ASCENT_START + elapsed / 1000), () => {})
}

watch(() => active, async (enabled) => {
  if (enabled) {
    await prepare()
    if (disposed || !active) return
    if (isWaiting) {
      isWaiting = false
      renderStreet()
    }
    scheduleIdle()
    return
  }
  clearIdle()
  if (run || ascending || !city) return
  cancelFrame()
  streetPosition = stopFor(question)
  renderStreet()
})

watch(() => finished, (result) => {
  if (result) {
    void ascend()
    return
  }
  if (ascending) sound?.stop()
  ascending = false
  question = 0
  streetPosition = 0
  cancelFrame()
  if (city) render(city.CITY_INTRO_SECONDS)
  scheduleIdle()
})

// Во время движения новый размер подхватит следующий кадр: лишний кадр между ними — рывок
function onResize() {
  renderer?.resize()
  if (!animationFrame) renderer?.redraw()
}

async function build() {
  let candidate: Renderer | null = null
  try {
    city = await withTimeout(import('./renderer'))
    const element = canvas.value
    if (disposed || !element) return
    isWaiting = state === 'clean' && !active && !run
    candidate = city.createStereometryRenderer(element)
    renderer = candidate
    if (!candidate) return
    await withTimeout(candidate.ready)
    if (disposed || renderer !== candidate || element !== canvas.value) return
    if (finished) {
      ascending = true
      renderAscent(city.CITY_ASCENT_END)
    } else {
      isWaiting = state === 'clean' && !active && !run
      const isBeforeIntro = isWaiting || run !== null
      if (isBeforeIntro) renderer.rehearse()
      // Последний кадр мелькнул бы перед началом интро
      render(state === 'assembled' || isBeforeIntro ? 0 : city.CITY_INTRO_SECONDS)
    }
    rendered.value = true
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize)
      observer.observe(element)
    }
    scheduleIdle()
  } catch {
    if (candidate !== renderer) return
    renderer?.dispose()
    renderer = null
    rendered.value = false
  }
}

onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (motion.matches) return
  document.addEventListener('visibilitychange', skipIfHidden)
  setup = build()
})

onBeforeUnmount(() => {
  disposed = true
  if (run || ascending) sound?.stop()
  cancelFrame()
  clearIdle()
  observer?.disconnect()
  document.removeEventListener('visibilitychange', skipIfHidden)
  renderer?.dispose()
  settle?.()
})

defineExpose({ play, skip, advance, interact })
</script>

<style scoped lang="scss">
.stereometry-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #faeee1 url('./poster.webp') center / cover no-repeat;
}

.stereometry-scene__canvas {
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;

  &--ready {
    opacity: 1;
  }
}
</style>
