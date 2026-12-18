<template>
  <NatRobot
    ref="robot"
    class="nat-kaleidoscope"
    :label="t('library.natKaleidoscopeLabel')"
    view-box="-100 -85 710 710"
    follows-cursor
    manual-joy
    @press="nextPattern"
  >
    <template #defs>
      <radialGradient :id="uid + '-dome'" cx=".35" cy=".2" r=".76">
        <stop stop-color="var(--color-white)" />
        <stop offset=".31" stop-color="var(--color-orange-light)" />
        <stop offset=".77" stop-color="var(--color-orange)" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </radialGradient>
      <linearGradient :id="uid + '-chrome'">
        <stop stop-color="var(--color-text-muted)" />
        <stop offset=".18" stop-color="rgb(var(--rgb-cool-light) / 1)" />
        <stop offset=".4" stop-color="var(--color-white)" />
        <stop offset=".77" stop-color="var(--color-night-text)" />
        <stop offset="1" stop-color="var(--color-text-muted)" />
      </linearGradient>
      <linearGradient :id="uid + '-glass'" x2=".28" y2="1">
        <stop stop-color="var(--color-white)" stop-opacity=".85" />
        <stop offset=".44" stop-color="var(--color-white)" stop-opacity=".02" />
        <stop offset=".91" stop-color="var(--color-white)" stop-opacity=".07" />
        <stop offset="1" stop-color="var(--color-white)" stop-opacity=".26" />
      </linearGradient>
      <path :id="uid + '-spark'" d="M0-24Q3-3 22 0Q3 3 0 24Q-3 3-22 0Q-3-3 0-24Z" />
    </template>

    <template #scene>
      <g class="nat-kaleidoscope__glass" :transform="glassTransform" stroke-linejoin="round">
        <g v-for="(gem, i) in gems" :key="i" :transform="drift(i)">
          <polygon :points="gem.outline" transform="translate(1 4)" :fill="gem.dark" :stroke="gem.dark" stroke-width="4" />
          <polygon :points="gem.outline" :fill="gem.base" :stroke="gem.light" stroke-width="3" />
          <polygon v-for="(face, j) in gem.faces" :key="j" :points="face.points" :fill="face.fill" />
          <polygon :points="gem.outline" :fill="'url(#' + uid + '-glass)'" stroke="var(--color-white)" stroke-opacity=".6" stroke-width="1.7" />
          <polyline :points="gem.glint" fill="none" stroke="var(--color-white)" stroke-linecap="round" stroke-width="3.5" opacity=".76" />
        </g>
      </g>
      <g transform="translate(255 270)">
        <use
          v-for="(spark, i) in sparks" :key="i"
          :href="'#' + uid + '-spark'" :transform="spark.transform" :fill="spark.fill"
        />
      </g>
    </template>

    <template #back>
      <ellipse cx="255" cy="146" rx="22" ry="10" :fill="'url(#' + uid + '-chrome)'" />
      <path
        d="M255 146V140L243 135 267 128 243 121 267 114 243 107 255 100V89"
        fill="none" stroke="var(--color-night-text)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"
      />
      <circle cx="255" cy="77" r="20" :fill="'url(#' + uid + '-dome)'" />
      <ellipse cx="249" cy="68" rx="6" ry="3" fill="var(--color-white)" opacity=".7" transform="rotate(-26 249 68)" />
    </template>
  </NatRobot>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId } from 'vue'
import { useI18n } from '#imports'
import NatRobot from '../NatRobot.vue'
import { playKaleidoscopeSound } from '../lib/natSounds'
import { useFrameLoop } from '../lib/useFrameLoop'

type Point = [number, number]
type Shape = Point[]
type Crystal = { points: Shape; color: string }

const { t } = useI18n()
const uid = useId()
const robot = ref<InstanceType<typeof NatRobot> | null>(null)
const FULL_TURN = 2 * Math.PI
const CRYSTAL_COUNT = 30
const SPARK_COUNT = 10
const JOIN_S = 0.98
const RELEASE_S = 4.25
const SCATTER_S = 0.97
const END_S = RELEASE_S + SCATTER_S
const SMILE_AT_S = 0.78
const SMILE_MS = 1800
const PULSE_START_S = 0.8
const PULSE_DURATION_S = 0.51
const COLORS = ['blue', 'orange', 'green']
const SIZES = [0.8, 0.34, 0.72, 0.37, 0.84, 0.36, 0.64, 0.34, 0.78, 0.37]
const SCATTER_COLORS = [0, 1, 2, 1, 0, 2, 2, 0, 1, 1, 2, 0, 0]
const SCATTER: Shape = [[0, -57], [32, -14], [24, 22], [0, 55], [-30, 16], [-26, -18]]
const SLIVER: Shape = [[17.1, -214.5], [36.4, -211.8], [51.5, -187.7], [13, -134], [18.9, -173.8], [24.4, -195.1]]
const PETAL: Shape = [[0, -226.9], [19.4, -212.6], [23.7, -194.2], [0, -137], [-23.7, -194.2], [-19.4, -212.6]]
const LANCE: Shape = [[0, -230.8], [21.6, -203.4], [22.6, -180.6], [0, -128], [-22.6, -180.6], [-21.6, -203.4]]
const FEATHER: Shape = [[50.5, -217.9], [51.5, -203.8], [41.3, -190.7], [19.3, -179.8], [18.9, -196.4], [31, -208.2]]
const FERN: Shape = [[78.2, -187.4], [78.4, -170.7], [64.4, -163.9], [11.9, -150.7], [23, -175.8], [52.1, -185.3]]
const RAY: Shape = [[2.2, -232.1], [22.9, -206.5], [50.8, -171.9], [3, -151.4], [2.5, -178.9], [2.3, -202.2]]
const CROWN: Shape = [[55.2, -169.9], [73.7, -163.4], [90.5, -157.6], [61.9, -136.8], [34.5, -147.9], [8.9, -151.3]]
const FLANK: Shape = [[95.9, -155.9], [126.8, -129.4], [148.7, -103.3], [128, -77], [84, -105], [67.5, -135]]

function rotate([x, y]: Point, angle: number): Point {
  return [Math.cos(angle) * x - Math.sin(angle) * y, Math.sin(angle) * x + Math.cos(angle) * y]
}

function reflect(points: Shape): Shape {
  return [points[0]!, ...points.slice(1).reverse()].map(([x, y]) => [-x, y])
}

function scatteredCrystal(i: number): Crystal {
  const angle = 0.202 + i * (FULL_TURN - 0.49) / (CRYSTAL_COUNT - 1)
  const size = SIZES[i % SIZES.length]!
  const radius = i % 2 ? 202 + 3 * Math.cos(i) : 282 + 3 * Math.sin(i)
  const points = SCATTER.map(point => {
    const [x, y] = rotate(point, 0.76 * Math.sin(i * 2.35))
    return rotate([x * size, y * size - radius], angle)
  })
  return { points, color: COLORS[SCATTER_COLORS[i % SCATTER_COLORS.length]!]! }
}

// В каждом узоре те же 30 стёклышек, по 3, 6 или 5 на сектор.
function pattern(sector: Shape[], colors: string[], offset = 0): Crystal[] {
  const sectorAngle = FULL_TURN * sector.length / CRYSTAL_COUNT
  return Array.from({ length: CRYSTAL_COUNT }, (_, i) => {
    const angle = (Math.floor(i / sector.length) + offset) * sectorAngle
    return {
      points: sector[i % sector.length]!.map(point => rotate(point, angle)),
      color: colors[i % colors.length]!,
    }
  })
}

const scattered = Array.from({ length: CRYSTAL_COUNT }, (_, i) => scatteredCrystal(i))
const patterns = [
  pattern([reflect(SLIVER), PETAL, SLIVER], ['green', 'orange', 'green', 'blue', 'orange', 'blue'], 0.5),
  pattern([reflect(FLANK), reflect(CROWN), reflect(RAY), RAY, CROWN, FLANK], ['green', 'orange', 'blue', 'blue', 'orange', 'green']),
  pattern([reflect(FERN), reflect(FEATHER), LANCE, FEATHER, FERN], ['blue', 'green', 'blue', 'green', 'blue']),
]

function mix([x, y]: Point, [toX, toY]: Point, amount: number): Point {
  return [x + (toX - x) * amount, y + (toY - y) * amount]
}

function paint({ points, color }: Crystal) {
  const base = `var(--color-${color})`
  const dark = `var(--color-${color}-dark)`
  const light = `var(--color-${color}-light)`
  const shades = [base, dark, light, dark, base, light]
  const center = points.reduce<Point>(([u, v], [x, y]) => [u + x / points.length, v + y / points.length], [0, 0])
  const tip = mix(points[0]!, center, 0.18)
  const outline = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
  return {
    base, dark, light,
    outline: outline.join(' '),
    faces: outline.map((point, i) => ({
      points: `${point} ${outline[(i + 1) % outline.length]} ${center}`,
      fill: shades[i],
    })),
    glint: [mix(tip, points[5]!, 0.6), tip, mix(tip, points[1]!, 0.34)].join(' '),
  }
}

const clock = ref(0)
const elapsed = ref(END_S)
const selected = ref(patterns.length - 1)
let stopSound: (() => void) | undefined

function ease(progress: number) {
  const p = Math.min(1, Math.max(0, progress))
  return p * p * (3 - 2 * p)
}

const joined = computed(() => ease(elapsed.value / JOIN_S) - ease((elapsed.value - RELEASE_S) / SCATTER_S))
const pulse = computed(() => {
  const progress = (elapsed.value - PULSE_START_S) / PULSE_DURATION_S
  return progress > 0 && progress < 1 ? Math.sin(Math.PI * progress) : 0
})
const gems = computed(() => {
  const amount = joined.value
  const target = patterns[selected.value]!
  return scattered.map((gem, i) => {
    const goal = target[i]!
    if (amount === 0) return paint(gem)
    if (amount === 1) return paint(goal)
    return paint({
      points: gem.points.map((point, j) => mix(point, goal.points[j]!, amount)),
      color: amount < 0.5 ? gem.color : goal.color,
    })
  })
})

const glassTransform = computed(() => {
  const p = joined.value
  const twist = 4 * p * (1 - p) * (elapsed.value < RELEASE_S ? -31 : 31)
  const spin = twist + p * 4 * Math.sin(clock.value * 1.65)
  return `translate(255 270) rotate(${spin}) scale(${1 + pulse.value * 0.045})`
})

function drift(i: number) {
  const t = clock.value
  const free = 1 - joined.value
  const x = 3 * Math.cos(t * 1.74 + i) * free
  const y = 5 * Math.sin(t * 1.7 + i * 2.3) * free
  return `translate(${x} ${y}) rotate(${1.4 * Math.sin(t * 1.8 + i) * free})`
}

const sparks = computed(() => Array.from({ length: SPARK_COUNT }, (_, i) => {
  const radius = (i % 2 ? 322 - 90 * joined.value : 175) + pulse.value * 12
  const angle = i * FULL_TURN / SPARK_COUNT + 0.29 + 0.024 * Math.sin(clock.value + i)
  const [x, y] = rotate([0, -radius], angle)
  const size = (0.44 + 0.18 * Math.cos(clock.value * 3 + i)) * (1 + pulse.value)
  return { transform: `translate(${x} ${y}) scale(${size})`, fill: `var(--color-${COLORS[i % COLORS.length]}-light)` }
}))

const loop = useFrameLoop((dt) => {
  if (loop.isReducedMotion()) return
  clock.value += dt
  if (elapsed.value >= END_S) return
  const previous = elapsed.value
  elapsed.value += dt
  if (previous < SMILE_AT_S && elapsed.value >= SMILE_AT_S) robot.value?.rejoice(SMILE_MS)
})

function nextPattern() {
  if (document.hidden) return
  const reduced = loop.isReducedMotion()
  stopSound?.()
  stopSound = playKaleidoscopeSound(reduced ? 0 : JOIN_S)
  selected.value = (selected.value + 1) % patterns.length
  if (reduced) {
    elapsed.value = JOIN_S + PULSE_DURATION_S
    robot.value?.rejoice(SMILE_MS)
    return
  }
  robot.value?.calm()
  elapsed.value = 0
}

function onVisibilityChange() {
  if (document.hidden) stopSound?.()
}

onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onUnmounted(() => {
  stopSound?.()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<style scoped lang="scss">
.nat-kaleidoscope {
  &__glass {
    filter: drop-shadow(0 7px 8px rgb(var(--rgb-blue) / 0.16));
  }

  @media (prefers-reduced-motion: reduce) {
    :deep(.nat-figure__face) {
      animation: none;
    }
  }
}
</style>
