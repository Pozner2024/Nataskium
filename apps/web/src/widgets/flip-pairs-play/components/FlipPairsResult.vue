<template>
  <div class="flip-pairs-result">
    <div class="flip-pairs-result__summary">
      <h1 ref="heading" class="flip-pairs-result__title" tabindex="-1">
        {{
          store.timedOut
            ? t('flipPairsPlay.result.timedOutTitle')
            : t('flipPairsPlay.result.finished', { title: store.title })
        }}
      </h1>
      <p v-if="store.timedOut" class="flip-pairs-result__note">
        {{ t('flipPairsPlay.result.timedOutNote') }}
      </p>
      <p v-if="store.timer.mode !== 'none' && store.elapsedSeconds !== null" class="flip-pairs-result__time">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="flip-pairs-result__again" type="button" @click="store.restart()">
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
import { useFlipPairsPlayStore } from '../store'

const { t } = useI18n()
const store = useFlipPairsPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.flip-pairs-result {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
}

.flip-pairs-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 100%;
  max-width: 420px;
  padding: 28px 20px;
  border: 1px solid var(--g-line);
  border-radius: var(--radius-l);
  background: var(--g-surface);
  text-align: center;
}

.flip-pairs-result__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;

  &:focus {
    outline: none;
  }
}

.flip-pairs-result__note {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  line-height: 1.45;
}

.flip-pairs-result__time {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  color: var(--g-accent);
}

.flip-pairs-result__again {
  @include play-action;
  margin-top: 8px;
}
</style>
