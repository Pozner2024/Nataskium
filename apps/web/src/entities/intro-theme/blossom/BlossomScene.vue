<template>
  <div class="blossom-scene" :style="CROP" :data-blossom-end="endsAt" aria-hidden="true">
    <div class="blossom-scene__page" :style="{ backgroundImage: dusk && `url(${dusk})` }" />
    <template v-if="isAnimated && phase !== 'still'">
      <canvas ref="canvas" class="blossom-scene__canvas" @webglcontextlost="onContextLost" />
      <canvas ref="steam" class="blossom-scene__steam" />
    </template>
    <div v-if="phase !== 'still'" class="blossom-scene__cover" :class="{ 'blossom-scene__cover--away': isReady }" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { isLightDevice } from '../stage/device'
import { useIntroStage } from '../stage/useIntroStage'
import type { IntroSound } from '../types'
import duskFull from './art/dusk-full.webp'
import duskSmall from './art/dusk-small.webp'
import { CROP } from './crop'
import type { Terrace } from './terrace'
import { motion } from './motion'

const { sound, active } = defineProps<{ sound: IntroSound | null; active: boolean }>()
const emit = defineEmits<{ clean: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const steam = useTemplateRef<HTMLCanvasElement>('steam')
// Тот же файл, что на экране ноутбука: в конце интро чёткость не меняется
const dusk = ref<string>()

async function load(signal: AbortSignal): Promise<Terrace> {
  const [{ createTerrace }, mesh, art] = await Promise.all([
    import('./terrace'),
    import('./geometry').then(({ prepareBlossom }) => prepareBlossom(signal)),
    import('./art').then(({ loadArt }) => loadArt(isLightDevice() ? 'small' : 'full', signal)),
    nextTick(),
  ])
  signal.throwIfAborted()
  const terrace = canvas.value && steam.value && createTerrace(canvas.value, steam.value, mesh, art)
  if (!terrace) throw new Error('Сцена террасы не создана')
  return terrace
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
  dusk.value = isLightDevice() ? duskSmall : duskFull
})
defineExpose({ play, skip })
</script>

<style scoped lang="scss">
.blossom-scene {
  position: absolute;
  inset: 0;
  // Пропорции окна проигрывателя, а не экрана: на вертикальном планшете окно горизонтальное
  container-type: size;
  overflow: hidden;
  pointer-events: none;
  background: #dcc3bb;

  &__page,
  &__canvas,
  &__steam,
  &__cover {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  // Та же часть экрана ноутбука, что в последнем кадре: формула finalHeight из motion.ts, числа — из crop.ts
  &__page {
    --height: max(var(--by-height) * 1cqh, var(--by-width) * 1cqw);

    background-repeat: no-repeat;
    background-position: center;
    background-size: calc(var(--height) * var(--ratio)) var(--height);
  }

  &__cover {
    background: #dcc3bb url('./art/poster-wide.webp') center / cover no-repeat;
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
