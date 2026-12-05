<template>
  <div class="rank-order-result">
    <div class="rank-order-result__summary">
      <h1 ref="heading" class="rank-order-result__title" tabindex="-1">
        {{
          store.timedOut
            ? t('rankOrderPlay.result.timedOutTitle')
            : t('rankOrderPlay.result.finished', { title: store.title })
        }}
      </h1>
      <p v-if="store.timedOut" class="rank-order-result__note">
        {{ t('rankOrderPlay.result.timedOutNote') }}
      </p>
      <p v-if="store.timer.mode !== 'none' && store.elapsedSeconds !== null" class="rank-order-result__time">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="rank-order-result__again" type="button" @click="store.restart()">
        {{ t('play.again') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace } from '@/shared'
import { useRankOrderPlayStore } from '../store'

const { t } = useI18n()
const store = useRankOrderPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.rank-order-result {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
}

.rank-order-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 28px 20px;
  border: 1px solid var(--g-line);
  border-radius: 24px;
  background: var(--g-surface);
  text-align: center;

  @include tablet {
    max-width: 460px;
  }
}

.rank-order-result__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;

  &:focus {
    outline: none;
  }
}

.rank-order-result__note {
  margin: 0;
  color: var(--g-muted);
  font-size: 16px;
  line-height: 1.45;
}

.rank-order-result__time {
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  color: var(--g-accent);
}

.rank-order-result__again {
  @include play-action;
  margin-top: 8px;
}
</style>
