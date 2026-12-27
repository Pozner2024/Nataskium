<template>
  <section class="group-sort-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="group-sort-play__sr-only">{{ store.title }}</h1>
    <p class="group-sort-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="group-sort-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="group-sort-play__status">
      <p class="group-sort-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'changed'" class="group-sort-play__status">
      <p class="group-sort-play__message" role="alert">{{ t('play.changed') }}</p>
      <button class="group-sort-play__button" type="button" @click="store.load()">{{ t('play.restart') }}</button>
    </div>

    <div v-else-if="store.status === 'failed'" class="group-sort-play__status">
      <p class="group-sort-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="group-sort-play__button" type="button" @click="store.retry()">{{ t('play.retry') }}</button>
    </div>

    <GroupSortResult v-else-if="store.phase === 'result'" />
    <GroupSortBoard v-else />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayGroupSortResponse } from '@/entities/group-sort'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import GroupSortBoard from './components/GroupSortBoard.vue'
import GroupSortResult from './components/GroupSortResult.vue'
import { useGroupSortPlayStore } from './store'
import { useGroupSortPlayTimer } from './useGroupSortPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayGroupSortResponse }>()

const { t } = useI18n()
const store = useGroupSortPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)

const timer = useGroupSortPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

onMounted(() => store.load(props.source, props.initial))
onBeforeUnmount(() => store.dispose())
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.group-sort-play {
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
    max-width: none;
    padding: 20px 24px 24px;
  }
}

.group-sort-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.group-sort-play__loading {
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
    animation: group-sort-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes group-sort-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.group-sort-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.group-sort-play__message {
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

.group-sort-play__button {
  @include play-secondary;
}
</style>
