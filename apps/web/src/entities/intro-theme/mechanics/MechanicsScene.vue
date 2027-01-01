<template>
  <div class="mechanics-scene" :class="{ 'mechanics-scene--poster': still }" aria-hidden="true">
    <canvas ref="canvas" class="mechanics-scene__canvas" :class="{ 'mechanics-scene__canvas--ready': rendered }" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { IntroSound, IntroSoundName } from '../types'
import { withTimeout } from '../withTimeout'
import type { MechanicsRest, MechanicsState } from './motion'

type RendererModule = typeof import('./renderer')
type Renderer = NonNullable<ReturnType<RendererModule['createMechanicsRenderer']>>
type Cue = readonly [seconds: number, name: IntroSoundName]
type Clip = {
  seconds: number
  cameraFrom: number
  stateAt: (seconds: number) => MechanicsState
  cues: readonly Cue[]
  // После этой секунды качество не снижается: смена чёткости была бы заметна
  checkUntil: number
  onFrame?: (seconds: number) => void
  onEnd: () => void
}

const { state = 'clean', sound = null, active = false } = defineProps<{
  state?: 'clean' | 'assembled'
  sound?: IntroSound | null
  // Идёт игра: сцена освещена, даже если интро не играло
  active?: boolean
}>()

const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const rendered = ref(false)
// WebGL нет или движение выключено: вместо сцены готовый кадр с горящей лампой
const still = ref(false)

const FRAME_INTERVAL_MS = 1000 / 30
// Кадры экрана приходят с дрожанием в доли миллисекунды: без допуска шаг на 60 и 120 Гц чередовался бы
const FRAME_TOLERANCE_MS = 4
// Среднее время нескольких кадров выше порога — устройство не успевает
const SLOW_FRAME_MS = 50
const VERY_SLOW_FRAME_MS = 120
const SLOW_SAMPLE = 4
const WARM_UP_FRAMES = 2

let scene: RendererModule | null = null
let renderer: Renderer | null = null
let observer: ResizeObserver | null = null
let ready: Promise<void> = Promise.resolve()
let run: Promise<void> | null = null
let settle: (() => void) | null = null
let frame = 0
let isDisposed = false
// Где маятник сейчас и где должен оказаться после всех смен вопроса
let rest: MechanicsRest | null = null
let wantedSide: MechanicsRest['side'] = 'button'

function finishRun() {
  if (!run) return
  settle?.()
  settle = null
  run = null
  emit('clean')
}

function stopFrames() {
  cancelAnimationFrame(frame)
  frame = 0
}

// Сразу покой в нужном положении, без движения
function drawSettled() {
  stopFrames()
  if (!scene) return
  rest ??= scene.INTRO_REST
  if (rest.side !== wantedSide) rest = scene.otherRest(rest)
  renderer?.renderSettled(scene.swingAt(rest, 0))
}

function skip() {
  if (run) sound?.stop()
  drawSettled()
  finishRun()
}

function dropRenderer() {
  renderer?.dispose()
  renderer = null
  rendered.value = false
  still.value = true
}

function onContextLost(event: Event) {
  event.preventDefault()
  dropRenderer()
  skip()
}

// Кадры в скрытой вкладке не рисуются: движение после возврата продолжилось бы с пропуском
function skipIfHidden() {
  if (document.hidden && frame) skip()
}

function animate({ seconds: duration, cameraFrom, stateAt, cues, checkUntil, onFrame, onEnd }: Clip) {
  stopFrames()
  const started = performance.now()
  let previous = started
  let warmUp = WARM_UP_FRAMES
  let intervals: number[] = []
  let nextCue = 0

  function checkSpeed(interval: number) {
    if (warmUp > 0) {
      warmUp--
      return
    }
    intervals.push(interval)
    if (intervals.length < SLOW_SAMPLE) return
    const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length
    intervals = []
    if (average > SLOW_FRAME_MS) renderer?.lowerQuality(average > VERY_SLOW_FRAME_MS)
  }

  function tick(now: number) {
    const seconds = Math.max(0, now - started) / 1000
    for (let cue = cues[nextCue]; cue && cue[0] <= seconds; cue = cues[++nextCue]) sound?.play(cue[1])
    if (seconds >= duration) {
      frame = 0
      onEnd()
      return
    }
    if (now - previous >= FRAME_INTERVAL_MS - FRAME_TOLERANCE_MS) {
      if (seconds < checkUntil) checkSpeed(now - previous)
      previous = now
      renderer?.renderMoving(cameraFrom + seconds, stateAt(seconds))
    }
    frame = requestAnimationFrame(tick)
    onFrame?.(seconds)
  }

  frame = requestAnimationFrame(tick)
}

// Ход доигрывается всегда: если вопрос успели сменить ещё раз, следующий ход начинается с этого места
function swingIfNeeded() {
  if (!scene || !renderer) return
  const { INTRO_REST, MECHANICS_SETTLED_SECONDS, SWING_EVENTS, SWING_SECONDS, otherRest, swingAt } = scene
  const from = rest ?? INTRO_REST
  if (from.side === wantedSide) {
    drawSettled()
    return
  }
  const next = otherRest(from)
  const { strike, arrival } = SWING_EVENTS[next.side]
  animate({
    seconds: SWING_SECONDS,
    cameraFrom: MECHANICS_SETTLED_SECONDS,
    stateAt: (seconds) => swingAt(from, seconds),
    checkUntil: SWING_SECONDS,
    cues: [[0, 'mechanicsRelease'], [strike, 'mechanicsStrikeSoft'], [arrival, 'mechanicsCatch']],
    onEnd: () => {
      rest = next
      swingIfNeeded()
    },
  })
}

// Смена вопроса: маятник переходит в другое положение позади карточки
function advance() {
  if (!renderer || !active) return
  wantedSide = wantedSide === 'button' ? 'magnet' : 'button'
  if (document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    drawSettled()
    return
  }
  // Интро ещё доводит камеру или идёт прошлый ход: новый начнётся сразу после него
  if (!frame) swingIfNeeded()
}

async function start() {
  await ready
  if (!run || isDisposed) return
  if (!renderer || !scene || document.hidden) {
    skip()
    return
  }
  const { EVENTS, MECHANICS_INTRO_SECONDS, MECHANICS_SETTLED_SECONDS, stateAt } = scene
  rest = null
  wantedSide = 'button'
  // Интро заканчивается раньше, чем камера: карточка задания появляется, пока камера доходит до места
  animate({
    seconds: MECHANICS_SETTLED_SECONDS,
    cameraFrom: 0,
    stateAt,
    checkUntil: EVENTS.leverHit,
    cues: [
      [EVENTS.release, 'mechanicsRoll'],
      [EVENTS.leverHit, 'mechanicsLever'],
      [EVENTS.strike, 'mechanicsStrike'],
      [EVENTS.switchClosed, 'mechanicsSwitch'],
    ],
    onFrame: (seconds) => {
      if (seconds >= MECHANICS_INTRO_SECONDS) finishRun()
    },
    onEnd: () => {
      finishRun()
      swingIfNeeded()
    },
  })
}

function play(): Promise<void> {
  if (run) return run
  const done = new Promise<void>((resolve) => (settle = resolve))
  run = done
  void start()
  return done
}

watch(() => active, (enabled) => {
  if (enabled && !frame) drawSettled()
})

onMounted(() => {
  const element = canvas.value
  if (!element) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    still.value = true
    return
  }
  element.addEventListener('webglcontextlost', onContextLost)
  document.addEventListener('visibilitychange', skipIfHidden)
  ready = (async () => {
    try {
      scene = await withTimeout(import('./renderer'))
      if (isDisposed) return
      renderer = scene.createMechanicsRenderer(element)
      if (!renderer) {
        still.value = true
        return
      }
      await renderer.ready
      if (isDisposed || !renderer) return
      if (active || state === 'assembled') drawSettled()
      else {
        // Кадр с горящей лампой вхолостую: иначе драйвер готовил бы её шейдеры посреди интро. На экран попадает только следующий
        renderer.renderMoving(scene.MECHANICS_SETTLED_SECONDS, scene.stateAt(scene.MECHANICS_SETTLED_SECONDS), true)
        renderer.renderMoving(0, scene.stateAt(0), true)
      }
      rendered.value = true
      if (typeof ResizeObserver === 'undefined') return
      observer = new ResizeObserver(() => renderer?.resize())
      observer.observe(element)
    } catch {
      dropRenderer()
    }
  })()
})

onBeforeUnmount(() => {
  isDisposed = true
  if (frame) sound?.stop()
  stopFrames()
  observer?.disconnect()
  document.removeEventListener('visibilitychange', skipIfHidden)
  canvas.value?.removeEventListener('webglcontextlost', onContextLost)
  renderer?.dispose()
  settle?.()
})

defineExpose({ play, skip, advance })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.mechanics-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #15171b;

  &--poster {
    background: #15171b url('./poster.webp') center / cover no-repeat;

    @media (orientation: portrait) {
      background-image: url('./poster-portrait.webp');
    }

    // Окно игры на планшете горизонтальное, даже когда сам экран вертикальный
    @include tablet {
      background-image: url('./poster.webp');
    }

    :fullscreen & {
      @media (orientation: portrait) {
        background-image: url('./poster-portrait.webp');
      }
    }
  }
}

.mechanics-scene__canvas {
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 0.4s ease;

  &--ready {
    opacity: 1;
  }
}
</style>
