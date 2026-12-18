<template>
  <button
    ref="root" type="button" class="nat-puzzle"
    :aria-label="t('library.natPuzzleLabel')"
    :aria-pressed="reducedMotion ? elapsed === SOLVED_S : undefined"
    @click="assemble"
  >
    <svg viewBox="-100 -85 710 710" aria-hidden="true">
      <defs>
        <radialGradient :id="uid + '-dome'" cx=".35" cy=".2" r=".76">
          <stop stop-color="var(--color-white)" />
          <stop offset=".31" stop-color="var(--color-orange-light)" />
          <stop offset=".77" stop-color="var(--color-orange)" />
          <stop offset="1" stop-color="var(--color-orange-dark)" />
        </radialGradient>
        <linearGradient :id="uid + '-gloss'" x1="0" x2=".28" y1="0" y2="1">
          <stop stop-color="var(--color-white)" stop-opacity=".58" />
          <stop offset=".47" stop-color="var(--color-white)" stop-opacity=".07" />
          <stop offset="1" stop-color="var(--color-white)" stop-opacity="0" />
        </linearGradient>
        <path
          :id="uid + '-tile'"
          d="M-60-38Q-60-60-38-60H51Q60-60 60-51V-22C60-13 63-12 70-16C100-33 100 33 70 16C63 12 60 13 60 22V54Q60 60 54 60H22C13 60 12 57 16 50C33 20-33 20-16 50C-12 57-13 60-22 60H-51Q-60 60-60 51Z"
        />
        <path :id="uid + '-star'" d="M0-24Q3-3 22 0Q3 3 0 24Q-3 3-22 0Q-3-3 0-24Z" />
        <template v-for="piece in pieces" :key="piece.id">
          <linearGradient :id="piece.id" x1=".2" y1="0" x2=".68" y2="1" :gradientTransform="piece.lightAngle">
            <stop :stop-color="piece.light" />
            <stop offset=".46" :stop-color="piece.fill" />
            <stop offset="1" :stop-color="piece.dark" />
          </linearGradient>
          <clipPath :id="piece.id + '-clip'">
            <use :href="'#' + uid + '-tile'" :transform="piece.rotation" />
          </clipPath>
        </template>
      </defs>

      <g ref="figureSpace" :transform="figureTransform">
        <NatFigure ref="figure" :gaze="gaze">
          <template #back>
            <ellipse cx="255" cy="146" rx="22" ry="10" fill="var(--color-blue-light)" />
            <path
              d="M255 146V140L243 135 267 128 243 121 267 114 243 107 255 100V89"
              fill="none" stroke="var(--color-night-text)" stroke-width="5.5" stroke-linejoin="round"
            />
            <circle cx="255" cy="77" r="20" :fill="'url(#' + uid + '-dome)'" />
            <ellipse cx="249" cy="68" rx="6" ry="3" fill="var(--color-white)" opacity=".7" transform="rotate(-26 249 68)" />
          </template>
        </NatFigure>
      </g>

      <!-- Боковые грани всех деталей лежат под лицевыми, чтобы не перекрывать стыки. -->
      <g v-for="(piece, i) in pieces" :key="piece.id + '-edge'" :transform="transforms[i]" :fill="piece.dark" :stroke="piece.dark" stroke-width="2">
        <use
          v-for="depth in EDGE_LAYERS" :key="depth"
          :href="'#' + uid + '-tile'" :transform="'translate(' + depth + ' ' + depth * 3 + ') ' + piece.rotation"
        />
      </g>
      <g v-for="(piece, i) in pieces" :key="piece.id" :transform="transforms[i]">
        <use :href="'#' + uid + '-tile'" :transform="piece.rotation" :fill="'url(#' + piece.id + ')'" :stroke="piece.light" stroke-width="2" />
        <g :clip-path="'url(#' + piece.id + '-clip)'">
          <path d="M-100-100H100V-55Q0-8-100 10Z" :fill="'url(#' + uid + '-gloss)'" />
          <use :href="'#' + uid + '-tile'" :transform="piece.rotation" fill="none" stroke="var(--color-white)" stroke-opacity=".37" stroke-width="5" />
          <path
            d="M-48-40Q-46-50-36-50H-21" fill="none" stroke="var(--color-white)" stroke-opacity=".76"
            stroke-linecap="round" stroke-width="6" :transform="piece.rotation"
          />
          <path
            v-if="shine !== null" d="M-34-110H5L-43 110H-82ZM14-110H25L-23 110H-34Z"
            fill="var(--color-white)" opacity=".34" :transform="'translate(' + (shine - piece.dx) + ' 0)'"
          />
        </g>
      </g>
      <use
        v-for="(star, i) in STARS" :key="i" :href="'#' + uid + '-star'"
        :fill="'var(--color-' + star.color + ')'" :transform="starTransforms[i]"
      />
    </svg>
  </button>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import { useOffscreenPause } from '../../lib'
import NatFigure from '../NatFigure.vue'
import { useNatGaze } from '../lib/gaze'
import { playPuzzleSound } from '../lib/natSounds'
import { useFrameLoop } from '../lib/useFrameLoop'

const props = defineProps<{ followsCursor?: boolean }>()
const { t } = useI18n()
const uid = useId()
const EDGE_LAYERS = [4, 3, 2, 1, 0]
const PIECES = [
  { color: 'blue', x: 17, y: 103, angle: -19, dx: -61, dy: -61, delay: 0.34 },
  { color: 'orange', x: 478, y: 91, angle: 16, dx: 61, dy: -61, delay: 0.66 },
  { color: 'blue', x: 475, y: 429, angle: 18, dx: 61, dy: 61, delay: 0.16 },
  { color: 'green', x: 32, y: 434, angle: -16, dx: -61, dy: 61, delay: 0 },
]
const STARS = [
  { x: 134, y: 38, dx: -58, dy: 32, color: 'orange-light' },
  { x: 518, y: 286, dx: -42, dy: 51, color: 'green-light' },
  { x: 38, y: 258, dx: 12, dy: 16, color: 'blue-light' },
  { x: 197, y: 493, dx: -127, dy: 2, color: 'orange-light' },
  { x: 350, y: 73, dx: 74, dy: -23, color: 'blue' },
  { x: 352, y: 508, dx: 90, dy: 30, color: 'green-light' },
]
const CENTER = { x: 255, y: 423 }
const FLIGHT_S = 0.82
const LIFT_S = 0.77
const RETURN_AT_S = 3.05
const RETURN_S = 0.84
const END_S = RETURN_AT_S + RETURN_S
const LOCK_TIMES = PIECES.map(piece => piece.delay + FLIGHT_S).sort((a, b) => a - b)
const SOLVED_S = Math.max(...LOCK_TIMES)
const SMILE_MS = 1250
const GLINT_START_S = 1.75
const GLINT_DURATION_S = 0.88
const pieces = PIECES.map((piece, index) => ({
  ...piece,
  id: uid + '-piece-' + index,
  rotation: `rotate(${index * 90})`,
  lightAngle: `rotate(${-index * 90} .5 .5)`,
  light: `var(--color-${piece.color}-light)`,
  fill: `var(--color-${piece.color})`,
  dark: `var(--color-${piece.color}-dark)`,
}))

const root = ref<HTMLButtonElement | null>(null)
const figureSpace = ref<SVGGElement | null>(null)
const figure = ref<InstanceType<typeof NatFigure> | null>(null)
const { isPaused } = useOffscreenPause(root)
const cursor = useNatGaze(figureSpace, isPaused, props.followsCursor)
const clock = ref(0)
const elapsed = ref(END_S)
const reducedMotion = ref(false)
let stopSound: (() => void) | undefined

function ease(progress: number) {
  const p = Math.min(1, Math.max(0, progress))
  return p * p * (3 - 2 * p)
}

function mix(from: number, to: number, progress: number) {
  return from + (to - from) * progress
}

const returning = computed(() => ease((elapsed.value - RETURN_AT_S) / RETURN_S))
const lift = computed(() => ease(elapsed.value / LIFT_S) - returning.value)
const gaze = computed(() => ({
  x: mix(cursor.value.x, Math.sin(elapsed.value * 5) * 0.4, lift.value),
  y: mix(cursor.value.y, 0.65, lift.value),
}))
const figureTransform = computed(() => {
  const y = 8 * Math.sin(clock.value * 2.1) - 100 * lift.value
  const tilt = 2.8 * Math.sin(clock.value * 1.6)
  return `translate(0 ${y}) rotate(${tilt} 255 280)`
})
const shine = computed(() => {
  const progress = (elapsed.value - GLINT_START_S) / GLINT_DURATION_S
  return progress > 0 && progress < 1 ? mix(-225, 255, progress) : null
})

const transforms = computed(() => pieces.map((piece, i) => {
  const p = ease((elapsed.value - piece.delay) / FLIGHT_S) - returning.value
  const bob = Math.sin(clock.value * 2 + i * 1.5)
  const arc = 4 * p * (1 - p)
  const top = piece.dy < 0
  const x = mix(piece.x + 4 * bob, CENTER.x + piece.dx, p) + Math.sign(piece.dx) * arc * (top ? 75 : 30)
  const y = mix(piece.y + 10 * bob, CENTER.y + piece.dy, p) + arc * (top ? -18 : 42)
  const angle = mix(piece.angle + 4 * bob, 0, p)
  return `translate(${x} ${y}) rotate(${angle}) scale(${mix(1.05, 1, p)})`
}))

const starTransforms = computed(() => STARS.map((star, i) => {
  const size = (i % 2 ? 0.94 : 0.63) + 0.21 * Math.sin(clock.value * 2.6 + i)
  const x = star.x + star.dx * lift.value
  const y = star.y + star.dy * lift.value
  return `translate(${x} ${y}) scale(${size})`
}))

const loop = useFrameLoop((dt) => {
  if (loop.isReducedMotion()) return
  clock.value += dt
  if (elapsed.value >= END_S) return
  const previous = elapsed.value
  elapsed.value += dt
  if (previous < SOLVED_S && elapsed.value >= SOLVED_S) figure.value?.rejoice(SMILE_MS)
  if (elapsed.value >= END_S) silence()
})

function silence() {
  stopSound?.()
  stopSound = undefined
}

function assemble() {
  if (document.hidden || isPaused.value) return
  if (loop.isReducedMotion()) {
    silence()
    const solved = elapsed.value === SOLVED_S
    elapsed.value = solved ? END_S : SOLVED_S
    if (solved) return figure.value?.calm()
    figure.value?.rejoice(SMILE_MS)
    stopSound = playPuzzleSound([0])
    return
  }
  if (elapsed.value < END_S) return
  elapsed.value = 0
  stopSound = playPuzzleSound(LOCK_TIMES)
}

function onVisibilityChange() {
  if (document.hidden) silence()
}

watch(isPaused, paused => { if (paused) silence() })
onMounted(() => {
  reducedMotion.value = loop.isReducedMotion()
  document.addEventListener('visibilitychange', onVisibilityChange)
})
onUnmounted(() => {
  silence()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<style scoped lang="scss">
.nat-puzzle {
  display: block;
  width: min(100%, calc(var(--nat-unit) * 710));
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 2px solid var(--focus-color);
    outline-offset: 8px;
    border-radius: 24px;
  }

  svg {
    display: block;
    width: 100%;
    overflow: visible;
  }

  @media (prefers-reduced-motion: reduce) {
    :deep(.nat-figure__face) {
      animation: none;
    }
  }
}
</style>
