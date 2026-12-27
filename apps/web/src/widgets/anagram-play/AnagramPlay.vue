<template>
  <section class="anagram-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="anagram-play__sr-only">{{ store.title }}</h1>
    <p class="anagram-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="anagram-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="anagram-play__status">
      <p class="anagram-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'changed'" class="anagram-play__status">
      <p class="anagram-play__message" role="alert">{{ t('play.changed') }}</p>
      <button class="anagram-play__button" type="button" @click="store.load()">{{ t('play.restart') }}</button>
    </div>

    <div v-else-if="store.status === 'failed'" class="anagram-play__status">
      <p class="anagram-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="anagram-play__button" type="button" @click="store.retry()">{{ t('play.retry') }}</button>
    </div>

    <AnagramResult v-else-if="store.phase === 'result'" />
    <AnagramBoard v-else />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayAnagramResponse } from '@/entities/anagram'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import AnagramBoard from './components/AnagramBoard.vue'
import AnagramResult from './components/AnagramResult.vue'
import { useAnagramPlayStore } from './store'
import { useAnagramPlayTimer } from './useAnagramPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayAnagramResponse }>()

const { t } = useI18n()
const store = useAnagramPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)

const timer = useAnagramPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

onMounted(() => store.load(props.source, props.initial))
onBeforeUnmount(() => store.dispose())
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.anagram-play {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  min-height: 100%;
  margin: 0 auto;
  padding: 8px var(--gutter) 24px;
  color: var(--g-text);

  @include tablet {
    max-width: none;
    padding: 16px 24px 24px;
  }

  @include desktop {
    max-width: 960px;
    padding: 20px 32px 24px;
  }
}

.anagram-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.anagram-play__loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 48px 0 0;
  color: var(--g-muted);
  font-weight: 500;

  &::before {
    content: '';
    width: 36px;
    height: 36px;
    border: 4px solid var(--g-surface);
    border-top-color: var(--g-accent);
    border-radius: 50%;
    animation: anagram-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes anagram-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.anagram-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.anagram-play__message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 700;
    line-height: 1;
  }
}

.anagram-play__button {
  @include play-secondary;
}
</style>
