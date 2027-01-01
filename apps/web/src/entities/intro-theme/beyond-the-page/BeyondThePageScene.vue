<template>
  <div class="beyond-the-page-scene" :data-beyond-the-page-end="endsAt" aria-hidden="true">
    <div class="beyond-the-page-scene__letters" />
    <canvas v-if="isAnimated && phase !== 'still'" ref="canvas" class="beyond-the-page-scene__canvas" @webglcontextlost="onContextLost" />
    <div v-if="phase !== 'still'" class="beyond-the-page-scene__cover" :class="{ 'beyond-the-page-scene__cover--away': isReady }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useIntroStage, type IntroScene } from '../stage/useIntroStage'
import type { IntroSound } from '../types'
import { motion } from './motion'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

async function load(signal: AbortSignal): Promise<IntroScene> {
  const [{ createLibrary }, art] = await Promise.all([
    import('./library'),
    import('./art').then(({ loadArt }) => loadArt(signal)),
    nextTick(),
  ])
  signal.throwIfAborted()
  const library = canvas.value && createLibrary(canvas.value, art)
  if (!library) throw new Error('Сцена библиотеки не создана')
  return library
}

const { phase, isAnimated, isReady, endsAt, play, skip, onContextLost } = useIntroStage({
  isHeavy: true,
  duration: motion.duration,
  sound: () => sound,
  active: () => active,
  load,
  onClean: () => emit('clean'),
})
defineExpose({ play, skip })
</script>

<style scoped lang="scss">
.beyond-the-page-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #000;

  &__letters,
  &__canvas,
  &__cover {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Последний кадр интро: он же фон задания
  &__letters {
    background: url('./art/letters-wide.webp') center / cover no-repeat;

    @container (max-aspect-ratio: 1) {
      background-image: url('./art/letters-tall.webp');
    }
  }

  &__cover {
    background: #1c0a05 url('./art/poster-wide.webp') center / cover no-repeat;
    transition: opacity 0.35s ease;

    @container (max-aspect-ratio: 1) {
      background-image: url('./art/poster-tall.webp');
    }

    &--away {
      opacity: 0;
    }
  }
}
</style>
