<template>
  <NatRobot
    ref="robot"
    class="nat-painter"
    :label="t('library.natPainterLabel')"
    view-box="-50 -28 610 610"
    :body-filter="fills.lift"
    manual-joy
    @press="onPress"
  >
    <template #defs>
      <filter :id="ids.lift" x="-50%" y="-65%" width="200%" height="230%">
        <feDropShadow dx="0" dy="11" stdDeviation="12" flood-color="var(--color-text)" flood-opacity=".22" />
      </filter>
      <filter :id="ids.small" x="-50%" y="-65%" width="200%" height="230%">
        <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="var(--color-text)" flood-opacity=".25" />
      </filter>
      <radialGradient :id="ids.blue" cx=".28" cy=".2" r=".83">
        <stop stop-color="var(--color-white)" />
        <stop offset=".28" stop-color="var(--color-blue-light)" />
        <stop offset=".66" :stop-color="BRAND_BLUE" />
        <stop offset="1" stop-color="var(--color-blue-dark)" />
      </radialGradient>
      <radialGradient :id="ids.orange" cx=".28" cy=".2" r=".85">
        <stop stop-color="var(--color-white)" />
        <stop offset=".37" stop-color="var(--color-orange-light)" />
        <stop offset=".76" :stop-color="BRAND_ORANGE" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </radialGradient>
      <radialGradient :id="ids.green" cx=".28" cy=".2" r=".85">
        <stop stop-color="var(--color-white)" />
        <stop offset=".38" stop-color="var(--color-green-light)" />
        <stop offset=".72" :stop-color="BRAND_GREEN" />
        <stop offset="1" stop-color="var(--color-green-dark)" />
      </radialGradient>
      <radialGradient :id="ids.ember" cx=".28" cy=".2" r=".85">
        <stop stop-color="var(--color-white)" />
        <stop offset=".4" stop-color="var(--color-orange-light)" />
        <stop offset=".8" :stop-color="DARK_ORANGE" />
        <stop offset="1" stop-color="var(--color-graphite)" />
      </radialGradient>
      <radialGradient :id="ids.cap" cx=".34" cy=".15" r=".82">
        <stop stop-color="var(--color-blue-light)" />
        <stop offset=".33" stop-color="var(--color-blue)" />
        <stop offset=".49" :stop-color="BRAND_BLUE" />
        <stop offset=".82" stop-color="var(--color-blue-dark)" />
        <stop offset="1" stop-color="var(--color-text)" />
      </radialGradient>
      <linearGradient :id="ids.silver">
        <stop stop-color="var(--color-text-muted)" />
        <stop offset=".11" stop-color="var(--color-blue-light)" />
        <stop offset=".28" stop-color="var(--color-white)" />
        <stop offset=".49" stop-color="var(--color-white)" />
        <stop offset=".86" stop-color="var(--color-text-muted)" />
        <stop offset="1" stop-color="var(--color-blue-light)" />
      </linearGradient>
      <linearGradient :id="ids.wood" x1=".1" y1="0" x2=".8" y2="1">
        <stop stop-color="var(--color-white)" />
        <stop offset=".88" stop-color="var(--color-orange-light)" />
        <stop offset="1" stop-color="var(--color-orange-light)" />
      </linearGradient>
      <linearGradient :id="ids.handle">
        <stop stop-color="var(--color-blue-dark)" />
        <stop offset=".26" stop-color="var(--color-blue-light)" />
        <stop offset=".53" stop-color="var(--color-blue)" />
        <stop offset=".86" stop-color="var(--color-blue-dark)" />
        <stop offset="1" stop-color="var(--color-text)" />
      </linearGradient>
      <linearGradient :id="ids.bristles" x1="0" y1=".1" x2=".9" y2=".3">
        <stop stop-color="var(--color-graphite)" />
        <stop offset=".31" stop-color="var(--color-orange-dark)" />
        <stop offset="1" stop-color="var(--color-graphite)" />
      </linearGradient>
      <path :id="ids.palette" fill-rule="evenodd" d="M22 131C-9 94 0 42 39 15C80-14 145-2 176 38C191 57 184 76 162 78C146 79 135 88 139 99C144 114 173 116 168 139C162 171 72 188 22 131Z M110 102a14.5 17 20 1 0 27 9a14.5 17 20 1 0-27-9Z"/>
      <g :id="ids.dab">
        <path d="M-17 1Q-15-16 0-17C10-18 17-11 17-1C17 10 13 16 1 16Q-19 16-17 1Z"/>
        <ellipse cx="-5" cy="-7" rx="6" ry="3" transform="rotate(-27 -5 -7)" fill="var(--color-white)" opacity=".7" />
      </g>
      <linearGradient :id="ids.arcPaint" gradientUnits="userSpaceOnUse" :x1="PARK_TIP.x" :y1="PARK_TIP.y" :x2="PAINT_END.x" :y2="PAINT_END.y">
        <stop offset="0" :stop-color="BRAND_ORANGE" />
        <stop offset=".33" :stop-color="BRAND_ORANGE" />
        <stop offset=".55" :stop-color="BRAND_GREEN" />
        <stop offset=".78" :stop-color="BRAND_BLUE" />
        <stop offset="1" :stop-color="BRAND_BLUE" />
      </linearGradient>
    </template>

    <template #back>
      <g :fill="fills.blue">
        <circle cx="49" cy="252" r="13"/><circle cx="25" cy="223" r="6"/>
        <path d="M67 298Q8 282 19 268Q30 254 67 298Z"/>
      </g>
      <circle cx="447" cy="364" r="11" :fill="fills.green"/>
      <circle cx="470" cy="343" r="5" :fill="fills.green"/>
    </template>

    <template #front>
      <g class="nat-painter__scene" :data-phase="phase">
        <g transform="rotate(-14 232 145)">
          <path d="M103 155Q231 106 352 157L347 185Q229 148 113 184Z" fill="var(--color-blue-dark)" :filter="fills.small" />
          <path d="M110 174Q230 133 350 178" stroke="var(--color-blue-light)" stroke-width="4" fill="none" opacity=".7" />
          <path d="M66 144C47 102 121 60 196 58C275 54 356 88 365 138C368 156 351 171 327 164C241 141 168 160 112 173C91 178 73 163 66 144Z" :fill="fills.cap" :filter="fills.small"/>
          <path d="M79 127C86 90 163 60 223 67C156 70 123 94 101 114Q76 142 79 127Z" fill="var(--color-white)" opacity=".38" />
          <path d="M91 166Q120 171 145 146Q138 160 153 162Z" fill="var(--color-text)" opacity=".55" />
          <path d="M295 105Q304 117 318 110Q327 108 325 118Q317 129 308 123Q303 119 301 129Q297 135 290 129Q287 126 292 122Q298 117 292 112Z" fill="var(--color-orange-light)" />
          <circle cx="331" cy="101" r="5" fill="var(--color-orange)" />
          <path d="M206 66V21" stroke="var(--color-text-muted)" stroke-width="7" stroke-linecap="round" />
          <path d="M204 62V21" stroke="var(--color-white)" stroke-width="3" />
          <ellipse cx="206" cy="64" rx="13" ry="6" :fill="fills.silver"/>
          <circle cx="206" cy="22" r="16" :fill="fills.orange" :filter="fills.small"/>
        </g>
        <path
          v-if="pose.progress > 0"
          class="nat-painter__arc"
          :d="strokePath"
          :stroke="fills.arcPaint"
          :opacity="pose.opacity"
          fill="none"
          stroke-width="9"
          stroke-linecap="round"
        />
        <g class="nat-painter__palette" transform="translate(24 324) rotate(-17 94 80)" :filter="fills.lift">
          <use :href="'#' + ids.palette" y="8" fill="var(--color-orange-dark)" />
          <use :href="'#' + ids.palette" y="4" fill="var(--color-orange)" />
          <use :href="'#' + ids.palette" :fill="fills.wood" stroke="var(--color-orange-light)" stroke-width="2" />
          <path d="M9 85Q7 32 68 10Q126-2 165 38" fill="none" stroke="var(--color-white)" stroke-width="5" stroke-linecap="round" opacity=".88" />
          <g :filter="fills.small">
            <use v-for="well in WELLS" :key="well.color" class="nat-painter__well" :href="'#' + ids.dab" :x="well.x" :y="well.y" :data-color="well.color" :fill="fills[well.paint]" />
          </g>
        </g>
        <circle v-if="pose.touching" :cx="pose.tip.x" :cy="pose.tip.y" r="13" fill="none" :stroke="fills[loadedPaint]" stroke-width="2.5" />
        <g class="nat-painter__brush" :transform="brushTransform" :filter="fills.lift">
          <path d="M-16-190C-21-115-10-10-4-1Q0 6 4-1C12-17 20-142 16-190Z" :fill="fills.handle"/>
          <path d="M-7-177Q-10-94-2-29" stroke="var(--color-blue-light)" stroke-width="3" stroke-linecap="round" opacity=".6" fill="none" />
          <path d="M-24-249L-16-171Q0-166 16-171L24-249Z" :fill="fills.silver" stroke="var(--color-text-muted)" stroke-width="1" />
          <path d="M-18-189Q0-183 18-189M-17-179Q0-173 17-179" fill="none" stroke="var(--color-graphite)" stroke-width="3" opacity=".65" />
          <path d="M-18-187Q0-181 18-187M-17-177Q0-171 17-177" fill="none" stroke="var(--color-white)" stroke-width="2" opacity=".85" />
          <path d="M-22-242C-50-298 8-298 0-359C28-336 52-285 23-242Q0-235-22-242Z" :fill="fills.bristles"/>
          <path d="M-23-243Q0-236 23-243" fill="none" stroke="var(--color-white)" stroke-width="6" stroke-linecap="round" />
          <path d="M-10-249Q-22-279 4-309M8-249Q21-280 15-299" fill="none" stroke="var(--color-orange-light)" stroke-width="3" opacity=".6" />
          <path class="nat-painter__brush-paint" d="M-28-271C-24-299 10-309 0-359C29-336 42-304 32-270Q24-281 16-276Q4-263-1-278Q-7-285-14-269Q-20-259-28-271Z" :fill="fills[loadedPaint]"/>
          <path d="M-16-285Q4-301 9-331" stroke="var(--color-white)" stroke-width="6" opacity=".67" fill="none" stroke-linecap="round" />
        </g>
        <g class="nat-painter__drops" :transform="BRUSH_REST" :filter="fills.lift">
          <ellipse cx="0" cy="-387" rx="10" ry="13" :fill="fills.orange"/>
          <circle cx="-30" cy="-370" r="6" :fill="fills.orange"/>
        </g>
      </g>
    </template>
  </NatRobot>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from '#imports'
import NatRobot from '../NatRobot.vue'
import { preparePainterDipSound, preparePainterStrokeSound } from '../lib/natSounds'

const { t } = useI18n()

type Point = { x: number; y: number }
type Paint = 'blue' | 'green' | 'orange' | 'ember'
type Pose = { tip: Point; angle: number; progress: number; opacity: number; smiling: boolean; touching: boolean }
type Phase = 'rest' | 'draw' | 'dip'

const BRAND_BLUE = '#4573F4'
const BRAND_GREEN = '#5BA339'
const BRAND_ORANGE = '#E98D34'
const DARK_ORANGE = '#C67127'
const WELLS = [
  { x: 37, y: 66, paint: 'blue', color: BRAND_BLUE },
  { x: 78, y: 35, paint: 'green', color: BRAND_GREEN },
  { x: 132, y: 40, paint: 'orange', color: BRAND_ORANGE },
  { x: 53, y: 116, paint: 'ember', color: DARK_ORANGE },
] as const
const PAINT_ORDER = [WELLS[2], WELLS[0], WELLS[1], WELLS[3]] as const

const BRUSH_LENGTH = 359
const PALETTE_OFFSET = { x: 24, y: 324 }
const PALETTE_PIVOT = { x: 94, y: 80 }
const PALETTE_ROTATION = -17
const PARK_PIVOT = { x: 345, y: 468 }
const PARK_ANGLE = 26
const DIP_ANGLE = 202
const PAINT_CONTROL = { x: 543, y: 314 }
const PAINT_END = { x: 419, y: 431 }
const PAINT_END_ANGLE = 159
const FIRST_PAINT_MS = 1700
const BETWEEN_PAINTS_MS = 6500
const PAINT_MS = 1250
const PARK_MS = 650
const DIP_DOWN_MS = 450
const DIP_HOLD_MS = 460
const DIP_UP_MS = 670
const RAD = Math.PI / 180

const uid = useId()
const names = ['lift', 'small', 'blue', 'green', 'orange', 'ember', 'cap', 'silver', 'wood', 'handle', 'bristles', 'palette', 'dab', 'arcPaint'] as const
const ids = Object.fromEntries(names.map((name) => [name, uid + '-' + name])) as Record<typeof names[number], string>
const fills = Object.fromEntries(names.map((name) => [name, 'url(#' + ids[name] + ')'])) as typeof ids

function rotate(point: Point, angle: number): Point {
  const sin = Math.sin(angle * RAD)
  const cos = Math.cos(angle * RAD)
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos }
}

const restOffset = rotate({ x: 0, y: -BRUSH_LENGTH }, PARK_ANGLE)
const PARK_TIP = { x: PARK_PIVOT.x + restOffset.x, y: PARK_PIVOT.y + restOffset.y }
const BRUSH_REST = `translate(${PARK_PIVOT.x} ${PARK_PIVOT.y}) rotate(${PARK_ANGLE})`

function wellPosition(well: Point): Point {
  const offset = rotate({ x: well.x - PALETTE_PIVOT.x, y: well.y - PALETTE_PIVOT.y }, PALETTE_ROTATION)
  return { x: PALETTE_OFFSET.x + PALETTE_PIVOT.x + offset.x, y: PALETTE_OFFSET.y + PALETTE_PIVOT.y + offset.y }
}

const robot = ref<InstanceType<typeof NatRobot> | null>(null)
const phase = ref<Phase>('rest')
const loadedPaint = ref<Paint>('orange')

function restingPose(): Pose {
  return { tip: PARK_TIP, angle: PARK_ANGLE, progress: 0, opacity: 0, smiling: false, touching: false }
}
const pose = shallowRef(restingPose())
let nextWell = 0

watch(() => pose.value.smiling, (isSmiling) => {
  if (isSmiling) robot.value?.rejoice()
  else robot.value?.calm()
}, { flush: 'sync' })

function mix(from: Point, to: Point, t: number): Point {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
}

function ease(progress: number) {
  const t = Math.max(0, Math.min(1, progress))
  return t * t * (3 - 2 * t)
}

function coordinate(point: Point) {
  return `${point.x.toFixed(2)} ${point.y.toFixed(2)}`
}

// И дуга, и кончик оригинальной кисти лежат на одной квадратичной кривой.
function arcAt(progress: number) {
  const guide = mix(PARK_TIP, PAINT_CONTROL, progress)
  return { guide, tip: mix(guide, mix(PAINT_CONTROL, PAINT_END, progress), progress) }
}

const strokePath = computed(() => {
  const { guide, tip } = arcAt(pose.value.progress)
  return `M${coordinate(PARK_TIP)} Q${coordinate(guide)} ${coordinate(tip)}`
})

const BRUSH_ENVELOPE = [
  { x: -36, y: -13 }, { x: 10, y: -41 }, { x: 33, y: 83 }, { x: -31, y: 96 },
  { x: 24, y: 114 }, { x: -24, y: 114 }, { x: 19, y: 191 }, { x: -19, y: 191 },
  { x: 13, y: 270 }, { x: -13, y: 270 }, { x: 0, y: 365 },
]

// В движении крупная кисть может уйти за край. При необходимости уменьшаем её вокруг кончика.
function visibleScale(tip: Point, angle: number) {
  let scale = 1
  for (const point of BRUSH_ENVELOPE) {
    const { x, y } = rotate(point, angle)
    if (x > 0) scale = Math.min(scale, (551 - tip.x) / x)
    if (x < 0) scale = Math.min(scale, (-41 - tip.x) / x)
    if (y > 0) scale = Math.min(scale, (538 - tip.y) / y)
    if (y < 0) scale = Math.min(scale, (-18 - tip.y) / y)
  }
  return scale
}

const brushTransform = computed(() => {
  if (phase.value === 'rest') return BRUSH_REST
  const { tip, angle } = pose.value
  return `translate(${coordinate(tip)}) rotate(${angle.toFixed(2)}) scale(${visibleScale(tip, angle).toFixed(3)}) translate(0 ${BRUSH_LENGTH})`
})

function drawingPose(elapsed: number): Pose {
  if (elapsed < PAINT_MS) {
    const progress = ease(elapsed / PAINT_MS)
    const { tip } = arcAt(progress)
    return { ...restingPose(), tip, angle: PARK_ANGLE + (PAINT_END_ANGLE - PARK_ANGLE) * progress, progress, opacity: 1 }
  }
  const t = ease((elapsed - PAINT_MS) / PARK_MS)
  const via = { x: 521, y: 290 }
  const tip = mix(mix(PAINT_END, via, t), mix(via, PARK_TIP, t), t)
  return { ...restingPose(), tip, angle: PAINT_END_ANGLE + (PARK_ANGLE - PAINT_END_ANGLE) * t, progress: 1, opacity: 1 - t }
}

function dippingPose(elapsed: number, from: Pose, well: typeof WELLS[number]): Pose {
  const target = wellPosition(well)
  if (elapsed >= DIP_DOWN_MS && elapsed <= DIP_DOWN_MS + DIP_HOLD_MS) {
    return { ...restingPose(), tip: target, angle: DIP_ANGLE, smiling: true, touching: true }
  }
  const leaving = elapsed > DIP_DOWN_MS + DIP_HOLD_MS
  const t = leaving ? 1 - ease((elapsed - DIP_DOWN_MS - DIP_HOLD_MS) / DIP_UP_MS) : ease(elapsed / DIP_DOWN_MS)
  const start = leaving ? PARK_TIP : from.tip
  const via = { x: (start.x + target.x) / 2, y: Math.min(start.y, target.y) + 32 }
  const tip = mix(mix(start, via, t), mix(via, target, t), t)
  const angle = leaving ? PARK_ANGLE : from.angle
  return {
    ...restingPose(), tip, angle: angle + (DIP_ANGLE - angle) * t,
    smiling: leaving,
  }
}

let observer: IntersectionObserver | undefined
let media: MediaQueryList | undefined
let isMounted = false
let isOnscreen = false
let frameId: number | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
let armedStroke: ReturnType<typeof preparePainterStrokeSound>
let stopStrokeSound: ((immediately?: boolean) => void) | undefined
let stopDipSound: ((immediately?: boolean) => void) | undefined

function mayAnimate() {
  return isMounted && isOnscreen && !document.hidden && !media?.matches
}

function stopPlayingStroke(immediately = false) {
  stopStrokeSound?.(immediately)
  stopStrokeSound = undefined
}

function cancelMotion(immediately = false) {
  stopPlayingStroke(immediately)
  stopDipSound?.(immediately)
  stopDipSound = undefined
  clearTimeout(idleTimer)
  if (frameId !== undefined) cancelAnimationFrame(frameId)
  idleTimer = undefined
  frameId = undefined
}

function schedulePaint(delay: number) {
  clearTimeout(idleTimer)
  if (!mayAnimate()) return
  idleTimer = setTimeout(() => {
    idleTimer = undefined
    startMotion('draw', PAINT_MS + PARK_MS, drawingPose)
  }, delay)
}

function startMotion(next: 'draw' | 'dip', duration: number, render: (elapsed: number, from: Pose) => Pose) {
  if (!mayAnimate()) return
  cancelMotion()
  let playStroke = next === 'draw' ? armedStroke : undefined
  if (next === 'draw') armedStroke = undefined
  const from = pose.value
  const started = performance.now()
  phase.value = next
  const tick = (now: number) => {
    if (!mayAnimate()) {
      cancelMotion(true)
      return
    }
    const elapsed = now - started
    if (elapsed >= duration) {
      frameId = undefined
      phase.value = 'rest'
      pose.value = restingPose()
      stopPlayingStroke()
      schedulePaint(next === 'dip' && armedStroke ? FIRST_PAINT_MS : BETWEEN_PAINTS_MS)
      return
    }
    pose.value = render(elapsed, from)
    if (playStroke && elapsed > 0) {
      if (elapsed < PAINT_MS) stopStrokeSound = playStroke((PAINT_MS - elapsed) / 1000)
      playStroke = undefined
    }
    if (next === 'draw' && elapsed >= PAINT_MS) stopPlayingStroke()
    frameId = requestAnimationFrame(tick)
  }
  frameId = requestAnimationFrame(tick)
}

function onPress() {
  if (document.hidden) return
  const well = PAINT_ORDER[nextWell]!
  nextWell = (nextWell + 1) % PAINT_ORDER.length
  const playDipSound = preparePainterDipSound()
  if (mayAnimate()) {
    let hasTouchedPaint = false
    armedStroke = preparePainterStrokeSound()
    startMotion('dip', DIP_DOWN_MS + DIP_HOLD_MS + DIP_UP_MS, (elapsed, from) => {
      const current = dippingPose(elapsed, from, well)
      if (current.touching && !hasTouchedPaint) {
        hasTouchedPaint = true
        loadedPaint.value = well.paint
        stopDipSound = playDipSound?.()
      }
      return current
    })
  } else {
    stopDipSound?.()
    stopDipSound = playDipSound?.()
    phase.value = 'dip'
    if (pose.value.smiling) robot.value?.rejoice()
    loadedPaint.value = well.paint
    pose.value = { ...restingPose(), tip: wellPosition(well), angle: DIP_ANGLE, smiling: true, touching: true }
  }
}

function syncActivity() {
  armedStroke = undefined
  cancelMotion(true)
  phase.value = 'rest'
  pose.value = restingPose()
  schedulePaint(FIRST_PAINT_MS)
}

onMounted(() => {
  isMounted = true
  media = window.matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener?.('change', syncActivity)
  document.addEventListener('visibilitychange', syncActivity)
  const element: unknown = robot.value?.$el
  if (element instanceof Element) {
    observer = new IntersectionObserver(([entry]) => {
      if (!isMounted || !entry || entry.isIntersecting === isOnscreen) return
      isOnscreen = entry.isIntersecting
      syncActivity()
    })
    observer.observe(element)
  }
})

onUnmounted(() => {
  isMounted = false
  armedStroke = undefined
  cancelMotion(true)
  observer?.disconnect()
  document.removeEventListener('visibilitychange', syncActivity)
  media?.removeEventListener?.('change', syncActivity)
})
</script>

<style scoped lang="scss">
.nat-painter :deep(.nat-robot__float) {
  animation: none;
}

@media (prefers-reduced-motion: reduce) {
  .nat-painter :deep(.nat-figure__face) {
    animation: none;
  }
}
</style>
