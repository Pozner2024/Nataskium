<template>
  <canvas ref="canvas" class="blossom-petals" aria-hidden="true" />
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { createDrop, drawPetal, drawRipple, DROP_S, moveDrop, type Drop } from './petals'
import { usePetalCanvas } from './usePetalCanvas'

// Быстрые ответы подряд не засыпают экран
const MAX_FALLING = 6

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let falling: { drop: Drop; start?: number }[] = []
let last: Drop | undefined

const { start } = usePetalCanvas(canvas, ({ ctx, sprites, size, now }) => {
  for (const item of falling) {
    item.start ??= now
    const { petal, ripples } = moveDrop(item.drop, (now - item.start) / 1000, size)
    for (const ripple of ripples) drawRipple(ctx, ripple)
    drawPetal(ctx, sprites, petal)
  }
  falling = falling.filter((item) => now - item.start! < DROP_S * 1000)
  return falling.length > 0
})

function drop() {
  const { clientWidth: width = 0, clientHeight: height = 0 } = canvas.value ?? {}
  if (!width || !height || falling.length >= MAX_FALLING || !start()) return
  last = createDrop({ width, height }, last)
  falling.push({ drop: last })
}

defineExpose({ drop })
</script>

<style scoped lang="scss">
.blossom-petals {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
