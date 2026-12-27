<template>
  <div class="word-search-play" :class="{ 'word-search-play--result': store.phase === 'result' }">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="word-search-play__sr-only">{{ store.title }}</h1>
    <p class="word-search-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="word-search-play__state" role="status">
      {{ t('wordSearchPlay.loading') }}
    </p>
    <p v-else-if="store.status === 'notFound'" class="word-search-play__state" role="alert">
      {{ t('wordSearchPlay.notFound') }}
    </p>
    <div v-else-if="store.status === 'failed'" class="word-search-play__state">
      <p role="alert">{{ t('wordSearchPlay.loadFailed') }}</p>
      <button class="word-search-play__retry" type="button" @click="store.load()">
        {{ t('wordSearchPlay.retry') }}
      </button>
    </div>
    <WordSearchResult v-else-if="store.phase === 'result'" />
    <WordSearchBoard v-else />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayWordSearchResponse } from '@/entities/word-search'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import WordSearchBoard from './components/WordSearchBoard.vue'
import WordSearchResult from './components/WordSearchResult.vue'
import { useWordSearchPlayStore } from './store'
import { useWordSearchPlayTimer } from './useWordSearchPlayTimer'

const props = defineProps<{
  source: PlaySource
  initial?: PlayWordSearchResponse
}>()

const { t } = useI18n()
const store = useWordSearchPlayStore()

const timer = useWordSearchPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerPause(store.pauseClock, store.resumeClock)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({
  title: () => store.title || 'Nataskium',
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

.word-search-play {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  &--result {
    min-height: 100%;
  }
}

.word-search-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.word-search-play__state {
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

.word-search-play__retry {
  @include play-secondary;
}
</style>
