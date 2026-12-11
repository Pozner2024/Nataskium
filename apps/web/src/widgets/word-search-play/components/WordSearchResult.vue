<template>
  <section class="ws-result">
    <p v-if="store.timedOut" class="ws-result__timeout">{{ t('play.timer.timeUp') }}</p>
    <h2 ref="heading" class="ws-result__heading" tabindex="-1">{{ t('wordSearchPlay.resultHeading') }}</h2>

    <div v-if="store.result" class="ws-result__score">
      <p class="ws-result__percent">{{ store.result.percent }}%</p>
      <p v-if="store.result.grade !== null" class="ws-result__grade">
        {{ t('play.result.grade', { grade: formatGradeLabel(store.result.grade, t) }) }}
      </p>
    </div>

    <p v-if="formattedTime" class="ws-result__time">
      {{ t('play.timer.elapsed', { time: formattedTime }) }}
    </p>

    <ul v-if="store.review && store.review.length > 0" class="ws-result__review">
      <li
        v-for="(entry, index) in store.review"
        :key="index"
        class="ws-result__review-item"
        :class="entry.found ? 'ws-result__review-item--ok' : 'ws-result__review-item--bad'"
      >
        <span class="ws-result__review-head">
          <span class="ws-result__review-mark" aria-hidden="true">{{ entry.found ? '✓' : '✗' }}</span>
          <span class="ws-result__review-word">{{ entry.word }}</span>
        </span>
        <span class="ws-result__review-status">
          {{ entry.found ? t('wordSearchPlay.foundStatus') : t('wordSearchPlay.missedStatus') }}
        </span>
      </li>
    </ul>

    <button class="ws-result__again" type="button" @click="store.restart()">
      {{ t('wordSearchPlay.playAgain') }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, formatGradeLabel } from '@/shared'
import { useWordSearchPlayStore } from '../store'

const { t } = useI18n()
const store = useWordSearchPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))

const formattedTime = computed(() =>
  store.timer.mode !== 'none' && store.elapsedSeconds !== null ? formatClock(store.elapsedSeconds) : null,
)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.ws-result {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  width: 100%;
  margin: 0 auto;
  padding: 20px 12px;
  text-align: center;

  @include tablet {
    max-width: 560px;
    gap: 18px;
    padding: 28px 20px;
  }
}

.ws-result__timeout {
  margin: 0;
  color: var(--g-bad);
  font-size: 14px;
  font-weight: 700;
}

.ws-result__heading {
  margin: 0;
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;

  &:focus {
    outline: none;
  }
}

.ws-result__score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.ws-result__percent {
  margin: 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: 36px;
  font-weight: 800;
  line-height: 1.1;
}

.ws-result__grade {
  margin: 0;
  color: var(--g-text);
  font-size: 18px;
  font-weight: 700;
}

.ws-result__time {
  margin: 0;
  color: var(--g-muted);
  font-size: 14px;
  font-weight: 600;
}

.ws-result__review {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin: 4px 0;
  padding: 0;
  list-style: none;
  text-align: start;
}

.ws-result__review-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border: 1.5px solid var(--g-line);
  border-radius: 10px;
  background: var(--g-surface);

  &--ok {
    border-color: var(--g-ok);
  }

  &--bad {
    border-color: var(--g-bad);
  }
}

.ws-result__review-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ws-result__review-mark {
  font-size: 14px;
  font-weight: 800;

  .ws-result__review-item--ok & {
    color: var(--g-ok);
  }

  .ws-result__review-item--bad & {
    color: var(--g-bad);
  }
}

.ws-result__review-word {
  color: var(--g-text);
  font-size: 15px;
  font-weight: 800;
}

.ws-result__review-status {
  color: var(--g-muted);
  font-size: 13px;
  font-weight: 600;
}

.ws-result__again {
  @include play-action;
  margin-top: 6px;
}
</style>
