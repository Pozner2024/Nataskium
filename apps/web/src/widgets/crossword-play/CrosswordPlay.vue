<template>
  <div class="crossword-play" :class="{ 'crossword-play--result': store.phase === 'result' }">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="crossword-play__sr-only">{{ store.title }}</h1>
    <p class="crossword-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="crossword-play__state" role="status">
      {{ t('crosswordPlay.loading') }}
    </p>
    <p v-else-if="store.status === 'notFound'" class="crossword-play__state" role="alert">
      {{ t('crosswordPlay.notFound') }}
    </p>
    <div v-else-if="store.status === 'failed'" class="crossword-play__state">
      <p role="alert">{{ t('crosswordPlay.loadFailed') }}</p>
      <button class="crossword-play__retry" type="button" @click="store.load()">
        {{ t('crosswordPlay.retry') }}
      </button>
    </div>
    <CrosswordResult v-else-if="store.phase === 'result'" />
    <CrosswordBoard v-else />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayCrosswordResponse } from '@/entities/crossword'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import CrosswordBoard from './components/CrosswordBoard.vue'
import CrosswordResult from './components/CrosswordResult.vue'
import { useCrosswordPlayStore } from './store'
import { useCrosswordPlayTimer } from './useCrosswordPlayTimer'

const props = defineProps<{
  source: PlaySource
  initial?: PlayCrosswordResponse
}>()

const { t } = useI18n()
const store = useCrosswordPlayStore()

const timer = useCrosswordPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerPause(store.pauseClock, store.resumeClock)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({
  title: () => (store.title ? `${store.title} — Nataskium` : 'Nataskium'),
})

onMounted(() => {
  void store.load(props.source, props.initial)
})

onBeforeUnmount(() => {
  store.dispose()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.crossword-play {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  &--result {
    min-height: 100%;
  }
}

.crossword-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.crossword-play__state {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px 12px;
  color: var(--g-text);
  text-align: center;
}

.crossword-play__retry {
  @include play-secondary;
}
</style>
