<template>
  <div ref="layer" class="rainbow-layer">
    <canvas ref="beam" class="rainbow-layer__part" />
    <canvas ref="fan" class="rainbow-layer__part" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { SWAP_SECONDS, paintBeam, paintRainbow, rainbowPose, swing, type Direction } from './rainbow'

const layer = useTemplateRef<HTMLElement>('layer')
const fan = useTemplateRef<HTMLCanvasElement>('fan')
const beam = useTemplateRef<HTMLCanvasElement>('beam')

let direction: Direction = 1
let turn = 1
let frame = 0
let observer: ResizeObserver | null = null

function place() {
  if (!layer.value || !fan.value || !beam.value) return
  const pose = rainbowPose(turn, layer.value.clientWidth, layer.value.clientHeight)
  Object.assign(fan.value.style, { width: `${pose.width}px`, height: `${pose.height}px`, transform: pose.fan, opacity: String(pose.fanOpacity) })
  Object.assign(beam.value.style, { width: `${pose.beamWidth}px`, height: `${pose.height}px`, transform: pose.beam, opacity: String(pose.beamOpacity) })
}

function rest() {
  cancelAnimationFrame(frame)
  frame = 0
  turn = direction
  place()
}

// Радуга уходит на другую сторону. Прошлый поворот не доигрывается: новый начинается с текущего места
function swap(isInstant: boolean): Direction {
  cancelAnimationFrame(frame)
  direction = direction === 1 ? -1 : 1
  if (isInstant) {
    rest()
    return direction
  }
  const from = turn
  const started = performance.now()
  function tick(now: number) {
    const progress = Math.max(0, now - started) / 1000 / SWAP_SECONDS
    if (progress >= 1) {
      rest()
      return
    }
    turn = swing(progress, direction, from)
    place()
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return direction
}

// После возврата на вкладку радуга уже на месте
function restIfHidden() {
  if (document.hidden && frame) rest()
}

onMounted(() => {
  if (fan.value) paintRainbow(fan.value)
  if (beam.value) paintBeam(beam.value)
  place()
  document.addEventListener('visibilitychange', restIfHidden)
  if (typeof ResizeObserver === 'undefined' || !layer.value) return
  observer = new ResizeObserver(place)
  observer.observe(layer.value)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  document.removeEventListener('visibilitychange', restIfHidden)
})

defineExpose({ swap })
</script>

<style scoped lang="scss">
.rainbow-layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.rainbow-layer__part {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 50% 100%;
  will-change: transform, opacity;
}
</style>
