<template>
  <div ref="viewport" class="chalkboard-scene" :class="{ 'chalkboard-scene--still': phase === 'still' }" :data-chalkboard-end="endsAt" aria-hidden="true">
    <ChalkboardFrame />
    <svg ref="starsLayer" class="chalkboard-scene__stars" :viewBox="viewBox" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern :id="chalkPattern" width="48" height="48" patternUnits="userSpaceOnUse">
          <rect width="48" height="48" fill="#f2f0e8" />
          <image :href="grainUrl" width="48" height="48" opacity=".55" preserveAspectRatio="none" />
        </pattern>
        <pattern :id="ochrePattern" width="36" height="36" patternUnits="userSpaceOnUse">
          <rect width="36" height="36" fill="#d5ad5c" />
          <image :href="grainUrl" width="36" height="36" opacity=".37" preserveAspectRatio="none" />
        </pattern>
      </defs>
      <g v-for="star in stars" :key="star.id" class="chalkboard-star" :class="{ 'chalkboard-star--lit': lit.includes(star.id), 'chalkboard-star--behind': isBehindText(star.x) }">
        <path class="chalkboard-star__powder" :d="star.path" :stroke-width="star.lineWidth * 1.8" pathLength="1" />
        <path class="chalkboard-star__line" :d="star.path" :stroke-width="star.lineWidth" :stroke="`url(#${chalkPattern})`" pathLength="1" />
        <path class="chalkboard-star__ochre" :d="star.path" :stroke-width="star.lineWidth * 1.12" :fill="`url(#${ochrePattern})`" :stroke="`url(#${ochrePattern})`" pathLength="1" />
      </g>
    </svg>
    <canvas
      v-if="isAnimated && phase !== 'still'"
      ref="canvas"
      class="chalkboard-scene__canvas"
      :class="{ 'chalkboard-scene__canvas--ready': isReady }"
      @webglcontextlost="onContextLost"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import { isLightDevice } from '../stage/device'
import { hasWeakGraphics } from '../stage/weakGraphics'
import { isPhoneScreen } from '../stage/phone'
import { loadImage } from '../stage/loadImage'
import { useIntroStage } from '../stage/useIntroStage'
import type { IntroSound } from '../types'
import ChalkboardFrame from './ChalkboardFrame.vue'
import modelUrl from './chalk.bin?url'
import grainUrl from './grain.webp'
import { camera, chooseLitStars, DURATION, STAR_COUNT, starLayout, starProgress } from './motion'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const viewport = useTemplateRef<HTMLDivElement>('viewport')
const starsLayer = useTemplateRef<SVGSVGElement>('starsLayer')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const chalkPattern = `chalkboard-grain-${useId()}`
const ochrePattern = `${chalkPattern}-ochre`
const aspect = ref(16 / 9)
const stars = computed(() => starLayout(aspect.value))
const viewBox = computed(() => {
  const { width, height } = camera(0, aspect.value)
  return `${-width / 2} ${-height / 2} ${width} ${height}`
})
const lit = ref<number[]>([])
// Звёзды за заданием бледнее, чтобы не спорить с текстом: на широкой доске оно стоит посередине, на вертикальной занимает всю ширину
const TEXT_HALF_WIDTH = 0.36

function isBehindText(x: number) {
  return aspect.value <= 1 || Math.abs(x) < camera(0, aspect.value).width * TEXT_HALF_WIDTH
}

let observer: ResizeObserver | undefined
let lastDraw = 0
const LIGHT_STAR_STEP = 0.03
let isPhone = false
let firstUnfinished = 0
const progress = new Float32Array(STAR_COUNT)

// Никакой второй отрисовки рисунка после интро: те же SVG-линии остаются на доске.
function drawStars(seconds: number) {
  const rewind = seconds < lastDraw
  // Линии на весь экран рисует процессор: телефону хватает 30 раз в секунду, мел при этом движется на полной скорости
  if (isPhone && !rewind && seconds < DURATION && seconds - lastDraw < LIGHT_STAR_STEP) return
  if (rewind) firstUnfinished = 0
  lastDraw = seconds
  const groups = starsLayer.value?.children
  if (!groups) return
  for (let index = firstUnfinished; index < STAR_COUNT; index++) {
    const visible = Math.fround(starProgress(index, seconds))
    if (visible === 0 && !rewind) break
    if (progress[index] === visible) {
      if (visible === 1) firstUnfinished = index + 1
      continue
    }
    const group = groups[index + 1] as SVGGElement | undefined
    if (!group) continue
    if (visible === 1) firstUnfinished = index + 1
    progress[index] = visible
    group.style.setProperty('--ink-offset', String(1 - visible))
    group.style.visibility = visible === 0 ? 'hidden' : 'visible'
  }
}

function resizeStars() {
  const element = viewport.value
  if (element && element.clientWidth && element.clientHeight) aspect.value = element.clientWidth / element.clientHeight
}

onMounted(() => {
  isPhone = isPhoneScreen()
  resizeStars()
  drawStars(lastDraw)
  if (typeof ResizeObserver === 'undefined' || !viewport.value) return
  observer = new ResizeObserver(resizeStars)
  observer.observe(viewport.value)
})
onBeforeUnmount(() => observer?.disconnect())

async function loadChalk(signal: AbortSignal) {
  const response = await fetch(modelUrl, { signal })
  if (!response.ok) throw new Error('Модель мела не загрузилась')
  return response.arrayBuffer()
}

async function load(signal: AbortSignal) {
  const [{ createChalkboard }, grain, model] = await Promise.all([
    import('./renderer'),
    loadImage(grainUrl, signal),
    loadChalk(signal),
    nextTick(),
  ])
  signal.throwIfAborted()
  if (!canvas.value) throw new Error('Холст доски недоступен')
  return createChalkboard(canvas.value, null, grain, model, isLightDevice() || hasWeakGraphics(), drawStars)
}

const { phase, isAnimated, isReady, endsAt, play, skip, onContextLost } = useIntroStage({
  duration: DURATION,
  isHeavy: true,
  sound: () => sound,
  active: () => active,
  load,
  onClean: () => {
    drawStars(DURATION)
    emit('clean')
  },
})

function answer() {
  if (phase.value === 'cover') return
  lit.value = chooseLitStars(lit.value)
}

defineExpose({ play, skip, answer })
</script>

<style scoped lang="scss">
.chalkboard-scene {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: #183d32;

  &__stars,
  &__canvas {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }

  &__canvas {
    opacity: 0;
    transition: opacity 0.18s ease;

    &--ready {
      opacity: 1;
    }
  }

  &--still .chalkboard-star {
    --ink-offset: 0;

    visibility: visible;
  }

  &--still .chalkboard-star--behind:not(.chalkboard-star--lit) {
    opacity: 0.4;
  }
}

.chalkboard-star {
  visibility: hidden;
  transition: opacity 0.32s ease;

  path {
    stroke-linejoin: round;
    stroke-linecap: round;
    stroke-dasharray: 1;
    stroke-dashoffset: var(--ink-offset, 1);
  }

  &__powder {
    fill: none;
    stroke: rgb(224 222 208 / .21);
    transition: opacity .32s ease;
  }

  &__line {
    fill: none;
    stroke-opacity: .92;
    transition: stroke-opacity .32s ease;
  }

  &__ochre {
    opacity: 0;
    fill-opacity: .74;
    stroke-opacity: .96;
    transition: opacity .32s ease;
  }

  &--lit &__ochre {
    opacity: 1;
  }

  &--lit &__line {
    stroke-opacity: 0;
  }

  &--lit &__powder {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .chalkboard-star,
  .chalkboard-star__line,
  .chalkboard-star__powder,
  .chalkboard-star__ochre { transition: none; }
}
</style>
