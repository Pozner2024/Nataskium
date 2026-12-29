<template>
  <div class="sand-gust" aria-hidden="true">
    <canvas ref="canvas" class="sand-gust__sand" width="960" height="540" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef } from 'vue'

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const DURATION_MS = 2100
const STREAMS_PER_RIDGE = 56
const TEXTURE_WIDTH = 160
const TEXTURE_HEIGHT = 80
const GRAINS_PER_TEXTURE = 3800
const SAND_COLORS = ['#744123', '#ba7136', '#d99956', '#eaba81']

// Координаты гребней на снимке end-wide.webp (sands-of-time/grains) и высота подъёма песка
const RIDGES = [
  [75, 365, 212, 352, 41],
  [302, 429, 472, 457, 32],
  [415, 402, 493, 378, 23],
  [562, 467, 757, 489, 21],
  [692, 371, 858, 359, 39],
] as const
let frame = 0

// Песчинки внутри струи сохраняют взаимное положение между кадрами.
function createDust() {
  const dust = document.createElement('canvas')
  dust.width = TEXTURE_WIDTH
  dust.height = TEXTURE_HEIGHT
  const ctx = dust.getContext('2d')
  if (!ctx) return dust
  for (let i = 0; i < GRAINS_PER_TEXTURE; i++) {
    const x = Math.random()
    const spread = Math.sin(Math.PI * x)
    const offset = (Math.random() + Math.random() - 1) * spread
    const y = 0.55 + offset * 0.39 - 0.1 * Math.sin(x * 5)
    ctx.globalAlpha = spread * (0.28 + Math.random() * 0.5)
    ctx.fillStyle = SAND_COLORS[i % SAND_COLORS.length]!
    ctx.fillRect(x * TEXTURE_WIDTH, y * TEXTURE_HEIGHT, 1.6, 1)
  }
  return dust
}

function createStreams() {
  return RIDGES.flatMap(([x, y, endX, endY, height]) =>
    Array.from({ length: STREAMS_PER_RIDGE }, () => {
      const along = Math.random()
      const lift = height * (0.08 + 0.82 * Math.random() ** 2)
      return {
        x: x + along * (endX - x),
        y: y + along * (endY - y),
        delay: 0.09 * along + Math.random() * 0.36,
        duration: 0.39 + Math.random() * 0.16,
        speed: 155 + Math.random() * 88 + lift,
        lift,
      }
    }),
  )
}

let dust: HTMLCanvasElement | undefined

function play() {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  cancelAnimationFrame(frame)
  dust ??= createDust()
  const texture = dust
  const streams = createStreams()
  const start = performance.now()

  const draw = (now: number) => {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    const progress = (now - start) / DURATION_MS
    if (progress >= 1 || document.hidden) return
    for (const stream of streams) {
      const t = (progress - stream.delay) / stream.duration
      if (t <= 0 || t >= 1) continue
      const x = stream.x + stream.speed * t
      const rise = stream.lift * 4 * t * (1 - t)
      const y = stream.y - rise + 32 * t * t
      const width = 48 + 156 * t
      const height = 9 + stream.lift * t * 2.2
      const slope = (64 * t - 4 * stream.lift * (1 - 2 * t)) / stream.speed
      ctx.globalAlpha = Math.sin(Math.PI * t) * (1 - t) * 0.62
      ctx.setTransform(1, slope, 0, 1, x, y)
      ctx.drawImage(texture, -width / 2, -height / 2, width, height)
    }
    ctx.resetTransform()
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
}

onBeforeUnmount(() => cancelAnimationFrame(frame))
defineExpose({ play })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.sand-gust {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  overflow: hidden;
  container-type: size;
  pointer-events: none;

  &__sand {
    width: 100%;
    height: 100%;
    object-fit: cover;

    @container (max-aspect-ratio: 1) {
      // Те же гребни на вертикальном снимке end-tall.webp (900 × 1950): он ближе в 0,5625 / 0,385 раза и ниже на 0,12 / 0,77 ширины
      --tall-width: max(100cqw, 100cqh * 900 / 1950);

      width: calc(var(--tall-width) * 1.461);
      height: auto;
      aspect-ratio: 16 / 9;
      transform: translateY(calc(var(--tall-width) * 0.156));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    display: none;
  }
}
</style>
