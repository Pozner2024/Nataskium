<template>
  <section class="flip-pairs-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="flip-pairs-play__sr-only">{{ store.title }}</h1>
    <p class="flip-pairs-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="flip-pairs-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="flip-pairs-play__status">
      <p class="flip-pairs-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'failed'" class="flip-pairs-play__status">
      <p class="flip-pairs-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="flip-pairs-play__button" type="button" @click="store.load()">{{ t('play.retry') }}</button>
    </div>

    <FlipPairsResult v-else-if="store.phase === 'result'" />
    <FlipPairsBoard v-else />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayFlipPairsResponse } from '@/entities/flip-pairs'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import FlipPairsBoard from './components/FlipPairsBoard.vue'
import FlipPairsResult from './components/FlipPairsResult.vue'
import { useFlipPairsPlayStore } from './store'
import { useFlipPairsPlayTimer } from './useFlipPairsPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayFlipPairsResponse }>()

const { t } = useI18n()
const store = useFlipPairsPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)

const timer = useFlipPairsPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

onMounted(() => store.load(props.source, props.initial))
onBeforeUnmount(() => store.dispose())
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.flip-pairs-play {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  min-height: 100%;
  margin: 0 auto;
  padding: 4px 4px 12px;
  color: var(--g-text);

  @include tablet {
    padding: 8px 8px 16px;
  }

  @include desktop {
    padding: 8px 12px 16px;
  }
}

.flip-pairs-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.flip-pairs-play__loading {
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
    animation: flip-pairs-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes flip-pairs-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.flip-pairs-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.flip-pairs-play__message {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
}

.flip-pairs-play__button {
  @include play-secondary;
}
</style>
