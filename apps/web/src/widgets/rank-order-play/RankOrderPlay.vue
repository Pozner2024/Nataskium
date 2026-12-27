<template>
  <section class="rank-order-play">
    <h1 v-if="store.status === 'ready' && store.phase !== 'result'" class="rank-order-play__sr-only">{{ store.title }}</h1>
    <p class="rank-order-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="rank-order-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="rank-order-play__status">
      <p class="rank-order-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'failed'" class="rank-order-play__status">
      <p class="rank-order-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="rank-order-play__button" type="button" @click="store.load()">{{ t('play.retry') }}</button>
    </div>

    <RankOrderResult v-else-if="store.phase === 'result'" />
    <RankOrderBoard v-else />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayRankOrderResponse } from '@/entities/rank-order'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import RankOrderBoard from './components/RankOrderBoard.vue'
import RankOrderResult from './components/RankOrderResult.vue'
import { useRankOrderPlayStore } from './store'
import { useRankOrderPlayTimer } from './useRankOrderPlayTimer'

const props = defineProps<{ source: PlaySource; initial?: PlayRankOrderResponse }>()

const { t } = useI18n()
const store = useRankOrderPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)

const timer = useRankOrderPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

onMounted(() => store.load(props.source, props.initial))
onBeforeUnmount(() => store.dispose())
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.rank-order-play {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  min-height: 100%;
  margin: 0 auto;
  padding: 4px 4px 12px;
  color: var(--g-text);

  @include tablet {
    max-width: 760px;
    padding: 16px 0 24px;
  }

  @include desktop {
    max-width: 860px;
  }

  :fullscreen & {
    @include desktop {
      max-width: 960px;
    }
  }
}

.rank-order-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.rank-order-play__loading {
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
    animation: rank-order-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes rank-order-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.rank-order-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.rank-order-play__message {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
}

.rank-order-play__button {
  @include play-secondary;
}
</style>
