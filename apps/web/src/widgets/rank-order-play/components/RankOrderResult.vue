<template>
  <div class="rank-order-result" :class="{ 'rank-order-result--graded': store.result !== null }">
    <div class="rank-order-result__summary">
      <h1 ref="heading" class="rank-order-result__title" tabindex="-1">
        {{ headingText }}
      </h1>
      <p v-if="store.timedOut" class="rank-order-result__note">
        {{ t('rankOrderPlay.result.timedOutNote') }}
      </p>

      <template v-if="store.result">
        <p class="rank-order-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
        <PlayResultGrade :result="store.result" class="rank-order-result__grade" />
        <p class="rank-order-result__stat">
          {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
        </p>
      </template>

      <p
        v-if="store.timer.mode !== 'none' && store.elapsedSeconds !== null"
        :class="store.result ? 'rank-order-result__stat' : 'rank-order-result__time'"
      >
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="rank-order-result__again" type="button" @click="store.restart()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.review" class="rank-order-result__review">
      <h2 class="rank-order-result__review-title">{{ t('rankOrderPlay.result.reviewTitle') }}</h2>
      <ol class="rank-order-result__list">
        <li
          v-for="(text, index) in store.review.correctOrder"
          :key="index"
          class="rank-order-result__row"
          :class="store.review.correctPositions[index] ? 'rank-order-result__row--correct' : 'rank-order-result__row--wrong'"
        >
          <span class="rank-order-result__row-num">{{ index + 1 }}</span>
          <div class="rank-order-result__row-body">
            <p class="rank-order-result__row-text">{{ text }}</p>
            <p
              v-if="!store.review.correctPositions[index] && store.submittedOrder[index]"
              class="rank-order-result__row-yours"
            >
              {{ t('rankOrderPlay.result.yourCard', { text: store.submittedOrder[index] }) }}
            </p>
          </div>
          <span
            class="rank-order-result__row-badge"
            :class="store.review.correctPositions[index] ? 'rank-order-result__row-badge--correct' : 'rank-order-result__row-badge--wrong'"
            role="img"
            :aria-label="store.review.correctPositions[index] ? t('rankOrderPlay.correctPosition') : t('rankOrderPlay.wrongPosition')"
          >
            {{ store.review.correctPositions[index] ? '✓' : '✕' }}
          </span>
        </li>
      </ol>
    </div>
    <p v-else-if="store.result" class="rank-order-result__hidden">{{ t('rankOrderPlay.result.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, PlayResultGrade } from '@/shared'
import { useRankOrderPlayStore } from '../store'

const { t } = useI18n()
const store = useRankOrderPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

const headingText = computed(() => {
  if (store.timedOut) return t('rankOrderPlay.result.timedOutTitle')
  if (store.result !== null) return t('rankOrderPlay.result.completed', { title: store.title })
  return t('rankOrderPlay.result.finished', { title: store.title })
})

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
  gap: 24px;
  padding: 24px 0;

  &--graded {
    justify-content: safe center;
  }

  &--graded:not(:has(.rank-order-result__review)) {
    gap: 16px;
    padding-block: 16px;

    .rank-order-result__summary {
      gap: 11px;
      padding-block: 20px;
    }
  }
}

.rank-order-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 28px 20px;
  border: 1px solid var(--g-line);
  border-radius: var(--radius-l);
  background: var(--g-surface);
  text-align: center;

  @include tablet {
    max-width: 460px;
  }
}

.rank-order-result__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.rank-order-result__note {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  line-height: 1.45;
}

.rank-order-result__percent {
  margin: 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-7xl);
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}

.rank-order-result__grade {
  margin: 0;
  padding: 8px 20px;
  border-radius: var(--radius-pill);
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.rank-order-result__stat {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.35;

  & + & {
    color: var(--g-muted);
  }
}

.rank-order-result__time {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  color: var(--g-accent);
}

.rank-order-result__again {
  @include play-action;
  margin-top: 8px;
}

.rank-order-result__review {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
}

.rank-order-result__review-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.rank-order-result__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rank-order-result__row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-bad);
  }
}

.rank-order-result__row-num {
  display: grid;
  flex: none;
  place-items: center;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: var(--radius-pill);
  background: var(--g-surface);
  border: 1px solid var(--g-line);
  color: var(--g-muted);
  font-family: var(--font-display);
  font-size: var(--text-xs);
  font-weight: 700;
}

.rank-order-result__row-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.rank-order-result__row-text {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.rank-order-result__row-yours {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  line-height: 1.35;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.rank-order-result__row-badge {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  color: var(--color-white);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1;

  &--correct {
    background: var(--color-green-dark);
  }

  &--wrong {
    background: var(--g-bad);
    color: var(--g-on-bad);
  }
}

.rank-order-result__hidden {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  line-height: 1.4;
  text-align: center;
}
</style>
