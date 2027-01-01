<template>
  <div class="sunny-desk-scene" :style="CROP" :data-sunny-desk-end="endsAt" aria-hidden="true">
    <div class="sunny-desk-scene__page" :style="{ backgroundImage: lake && `url(${lake})` }" />
    <template v-if="isAnimated && phase !== 'still'">
      <canvas ref="canvas" class="sunny-desk-scene__canvas" @webglcontextlost="onContextLost" />
      <canvas ref="steam" class="sunny-desk-scene__steam" />
    </template>
    <div v-if="phase !== 'still'" class="sunny-desk-scene__cover" :class="{ 'sunny-desk-scene__cover--away': isReady }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { isLightDevice } from '../stage/device'
import { useIntroStage } from '../stage/useIntroStage'
import type { IntroSound } from '../types'
import lakeFull from './art/lake-full.webp'
import lakeSmall from './art/lake-small.webp'
import { CROP } from './crop'
import type { Desk } from './desk'
import { motion } from './motion'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const steam = useTemplateRef<HTMLCanvasElement>('steam')
// Тот же файл, что на экране ноутбука: в конце интро чёткость не меняется
const lake = ref<string>()

async function load(signal: AbortSignal): Promise<Desk> {
  const [{ createDesk }, mesh, art] = await Promise.all([
    import('./desk'),
    import('./geometry').then(({ prepareDesk }) => prepareDesk(signal)),
    import('./art').then(({ loadArt }) => loadArt(isLightDevice() ? 'small' : 'full', signal)),
    nextTick(),
  ])
  signal.throwIfAborted()
  const desk = canvas.value && steam.value && createDesk(canvas.value, steam.value, mesh, art)
  if (!desk) throw new Error('Сцена стола не создана')
  return desk
}

const { phase, isAnimated, isReady, endsAt, play, skip, onContextLost } = useIntroStage({
  isHeavy: true,
  duration: motion.duration,
  sound: () => sound,
  active: () => active,
  load,
  onClean: () => emit('clean'),
})
onMounted(() => {
  lake.value = isLightDevice() ? lakeSmall : lakeFull
})
defineExpose({ play, skip })
</script>

<style scoped lang="scss">
.sunny-desk-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #466584;

  &__page,
  &__canvas,
  &__steam,
  &__cover {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Та же часть экрана ноутбука, что в последнем кадре: формула finalView из motion.ts, числа — из crop.ts
  &__page {
    --height: max(min(var(--by-height) * 1cqh, var(--by-width) * 1cqw), var(--cover-height) * 1cqh, var(--cover-width) * 1cqw);
    --width: calc(var(--height) * var(--ratio));

    background-repeat: no-repeat;
    background-position:
      clamp(100cqw - var(--width) * (1 - var(--margin)), 50cqw - var(--width) * var(--summit-x), var(--width) * var(--margin) * -1)
      calc(clamp(100cqh - var(--height) * (1 - var(--margin)), 50cqh - var(--height) * var(--summit-y), var(--height) * var(--margin) * -1) - var(--height) * var(--lake-top));
    background-size: var(--width) calc(var(--height) * var(--lake-height));
  }

  &__cover {
    background: #466584 url('./art/poster-wide.webp') center / cover no-repeat;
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
