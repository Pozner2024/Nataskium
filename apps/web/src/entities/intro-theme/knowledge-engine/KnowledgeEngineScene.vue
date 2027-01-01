<template>
  <div class="knowledge-engine-scene" :data-knowledge-engine-end="endsAt" aria-hidden="true">
    <div class="knowledge-engine-scene__backdrop">
      <div class="knowledge-engine-scene__plate">
        <img ref="plate" class="knowledge-engine-scene__base" src="./clockwork.webp" alt="" @load="scheduleClockwork">
        <canvas ref="gearCanvas" width="1672" height="941" class="knowledge-engine-scene__wheels" />
      </div>
    </div>
    <canvas
      v-if="isAnimated && phase !== 'still'"
      ref="canvas"
      class="knowledge-engine-scene__canvas"
      :class="{ 'knowledge-engine-scene__canvas--running': phase === 'playing' }"
      @webglcontextlost="onContextLost"
    />
    <div v-if="phase === 'cover'" class="knowledge-engine-scene__cover" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { isLightDevice } from '../stage/device'
import { hasWeakGraphics } from '../stage/weakGraphics'
import { useIntroStage } from '../stage/useIntroStage'
import type { IntroSound } from '../types'
import { createClockwork } from './clockwork'
import { DURATION } from './motion'
import { prepareWatch } from './prepare'

const { sound, active, finished = false } = defineProps<{ sound: IntroSound | null; active: boolean; finished?: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const plate = useTemplateRef<HTMLImageElement>('plate')
const gearCanvas = useTemplateRef<HTMLCanvasElement>('gearCanvas')
let clockwork: ReturnType<typeof createClockwork> | undefined
let cancelPreparation: (() => void) | undefined

async function load(signal: AbortSignal) {
  const light = isLightDevice() || hasWeakGraphics()
  const [{ createEngine }, model] = await Promise.all([import('./renderer'), prepareWatch(light, signal), nextTick()])
  signal.throwIfAborted()
  if (!canvas.value) throw new Error('Холст часов недоступен')
  return createEngine(canvas.value, model, light)
}

const { phase, isAnimated, endsAt, play, skip, onContextLost } = useIntroStage({
  duration: DURATION,
  isHeavy: true,
  sound: () => sound,
  active: () => active,
  load,
  onClean: () => emit('clean'),
})

function prepareClockwork() {
  if (!active || phase.value !== 'still' || !gearCanvas.value || !plate.value?.naturalWidth) return
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  clockwork ??= createClockwork(gearCanvas.value, plate.value)
  return clockwork
}

// Маски и шейдер колёс готовятся уже после освобождения сцены интро, в свободный момент до первого ответа.
function scheduleClockwork() {
  if (clockwork || cancelPreparation || !active || phase.value !== 'still' || !plate.value?.naturalWidth) return
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const prepare = () => {
    cancelPreparation = undefined
    prepareClockwork()
  }
  if (typeof window.requestIdleCallback === 'function' && typeof window.cancelIdleCallback === 'function') {
    const idle = window.requestIdleCallback(prepare, { timeout: 1000 })
    cancelPreparation = () => window.cancelIdleCallback(idle)
  } else {
    const timer = window.setTimeout(prepare, 100)
    cancelPreparation = () => window.clearTimeout(timer)
  }
}

function answer() {
  cancelPreparation?.()
  cancelPreparation = undefined
  prepareClockwork()?.answer()
}

onMounted(scheduleClockwork)
watch([phase, () => active], scheduleClockwork, { flush: 'post' })

watch(() => finished, done => {
  if (!done) clockwork?.reset()
})
onBeforeUnmount(() => {
  cancelPreparation?.()
  clockwork?.dispose()
})
defineExpose({ play, skip, answer })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.knowledge-engine-scene {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 38% 30%, #292d32, #101216 72%);

  &__backdrop {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template: 100% / 100%;
    place-items: center;
    overflow: hidden;
    container-type: size;
  }

  &__plate {
    position: relative;
    width: 100cqmax;
    height: 100cqmin;

    @container (aspect-ratio < 1) {
      rotate: -90deg;
    }

    &::after {
      --edge: rgb(var(--engine-graphite, 16 18 22) / 0.46);
      --shade: rgb(var(--engine-graphite, 16 18 22) / 0.72);

      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, var(--edge), var(--shade) 18% 82%, var(--edge));
    }
  }

  &__base,
  &__wheels {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &__canvas,
  &__cover {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  &__cover {
    background: #101216 url('./cover.webp') 41% center / cover no-repeat;
  }

  &__canvas--running {
    z-index: var(--z-player-rail);
  }
}
</style>
