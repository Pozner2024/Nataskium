<template>
  <section class="crossword-result">
    <h1 ref="heading" class="crossword-result__heading" tabindex="-1">
      {{ t('crosswordPlay.result.finished', { title: store.title }) }}
    </h1>
    <p v-if="store.timedOut" class="crossword-result__note">{{ t('crosswordPlay.result.timedOutNote') }}</p>

    <template v-if="store.result">
      <p class="crossword-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <PlayResultGrade :result="store.result" class="crossword-result__grade" />
      <p class="crossword-result__stat">
        {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
      </p>
    </template>

    <p v-if="formattedTime" class="crossword-result__stat crossword-result__stat--time">
      {{ t('play.timer.elapsed', { time: formattedTime }) }}
    </p>

    <button class="crossword-result__again" type="button" @click="store.restart()">{{ t('play.again') }}</button>

    <p v-if="!store.review" class="crossword-result__hidden">{{ t('crosswordPlay.result.hidden') }}</p>
    <h2 v-else-if="store.review.length > 0" class="crossword-result__review-title">{{ t('crosswordPlay.result.reviewTitle') }}</h2>
    <ul v-if="store.review && store.review.length > 0" class="crossword-result__review">
      <li
        v-for="(entry, index) in store.review"
        :key="index"
        class="crossword-result__review-item"
        :class="entry.correct ? 'crossword-result__review-item--ok' : 'crossword-result__review-item--bad'"
      >
        <span class="crossword-result__review-head">
          <span class="crossword-result__review-mark" aria-hidden="true">{{ entry.correct ? '✓' : '✗' }}</span>
          <span class="crossword-result__review-word">{{ entry.word }}</span>
        </span>
        <span class="crossword-result__review-clue">{{ store.words[index]?.clue ?? '' }}</span>
      </li>
    </ul>

  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, PlayResultGrade } from '@/shared'
import { useCrosswordPlayStore } from '../store'

const { t } = useI18n()
const store = useCrosswordPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))

const formattedTime = computed(() =>
  store.timer.mode !== 'none' && store.elapsedSeconds !== null ? formatClock(store.elapsedSeconds) : null,
)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.crossword-result {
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

.crossword-result__heading {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;

  &:focus {
    outline: none;
  }
}

.crossword-result__note {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-l);
  font-weight: 500;
  line-height: 1.4;
}

.crossword-result__percent {
  margin: 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-7xl);
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}

.crossword-result__grade {
  margin: 0;
  padding: 10px 24px;
  border-radius: var(--radius-pill);
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  color: var(--g-text);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.crossword-result__stat {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.35;

  &--time {
    color: var(--g-muted);
  }
}

.crossword-result__hidden {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  line-height: 1.4;
}

.crossword-result__review-title {
  margin: 16px 0 0;
  color: var(--g-text);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.crossword-result__review {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin: 4px 0;
  padding: 0;
  list-style: none;
  text-align: start;
}

.crossword-result__review-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  border-radius: var(--radius-s);
  border: 1.5px solid var(--g-line);
  background: var(--g-surface);
  overflow-wrap: anywhere;

  &--ok {
    border-color: var(--g-ok);
  }

  &--bad {
    border-color: var(--g-bad);
  }
}

.crossword-result__review-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.crossword-result__review-mark {
  font-size: var(--text-s);
  font-weight: 800;

  .crossword-result__review-item--ok & {
    color: var(--g-ok);
  }

  .crossword-result__review-item--bad & {
    color: var(--g-bad);
  }
}

.crossword-result__review-word {
  color: var(--g-text);
  font-size: var(--text-m);
  font-weight: 800;
}

.crossword-result__review-clue {
  color: var(--g-muted);
  font-size: var(--text-s);
}

.crossword-result__again {
  @include play-action;

  min-height: 60px;
  margin-top: 14px;
  font-size: var(--text-xl);
}
</style>
