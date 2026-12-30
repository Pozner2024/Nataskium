<template>
  <div class="knowledge-engine-scene" :data-knowledge-engine-end="endsAt" aria-hidden="true">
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
import { nextTick, useTemplateRef } from 'vue'
import { isLightDevice } from '../stage/device'
import { useIntroStage } from '../stage/useIntroStage'
import type { IntroSound } from '../types'
import { DURATION } from './motion'
import { prepareWatch } from './prepare'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

async function load(signal: AbortSignal) {
  const light = isLightDevice()
  const [{ createEngine }, model] = await Promise.all([import('./renderer'), prepareWatch(light, signal), nextTick()])
  signal.throwIfAborted()
  if (!canvas.value) throw new Error('Холст часов недоступен')
  return createEngine(canvas.value, model, light)
}

const { phase, isAnimated, endsAt, play, skip, onContextLost } = useIntroStage({
  duration: DURATION,
  sound: () => sound,
  active: () => active,
  load,
  onClean: () => emit('clean'),
})

defineExpose({ play, skip })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.knowledge-engine-scene {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 38% 30%, #292d32, #101216 72%);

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
