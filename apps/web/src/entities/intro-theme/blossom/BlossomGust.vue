<template>
  <canvas ref="canvas" class="blossom-gust" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { createGust, drawPetal, GUST_S, moveGust } from './petals'
import { usePetalCanvas } from './usePetalCanvas'

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const gust = createGust()
let started: number | undefined

const { prepare, start } = usePetalCanvas(canvas, ({ ctx, sprites, size, now }) => {
  started ??= now
  const seconds = (now - started) / 1000
  for (const item of gust) {
    const petal = moveGust(item, seconds, size)
    if (petal) drawPetal(ctx, sprites, petal)
  }
  return seconds < GUST_S
})

onMounted(async () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (await prepare()) start()
})
</script>

<style scoped lang="scss">
.blossom-gust {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
