<template>
  <section class="crossword-result">
    <p v-if="store.timedOut" class="crossword-result__timeout">{{ t('play.timer.timeUp') }}</p>
    <h2 class="crossword-result__heading">{{ t('crosswordPlay.resultHeading') }}</h2>

    <div v-if="store.result" class="crossword-result__score">
      <p class="crossword-result__percent">{{ store.result.percent }}%</p>
      <p v-if="store.result.grade !== null" class="crossword-result__grade">
        {{ t('play.result.grade', { grade: formatGradeLabel(store.result.grade, t) }) }}
      </p>
    </div>

    <p v-if="formattedTime" class="crossword-result__time">
      {{ t('play.timer.elapsed', { time: formattedTime }) }}
    </p>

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

    <button class="crossword-result__again" type="button" @click="store.restart()">
      {{ t('crosswordPlay.playAgain') }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { formatGradeLabel } from '@/shared'
import { useCrosswordPlayStore } from '../store'

const { t } = useI18n()
const store = useCrosswordPlayStore()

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

.crossword-result__timeout {
  margin: 0;
  color: var(--g-bad);
  font-size: 14px;
  font-weight: 700;
}

.crossword-result__heading {
  margin: 0;
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
}

.crossword-result__score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.crossword-result__percent {
  margin: 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: 36px;
  font-weight: 800;
  line-height: 1.1;
}

.crossword-result__grade {
  margin: 0;
  color: var(--g-text);
  font-size: 18px;
  font-weight: 700;
}

.crossword-result__time {
  margin: 0;
  color: var(--g-muted);
  font-size: 14px;
  font-weight: 600;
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
  border-radius: 10px;
  border: 1.5px solid var(--g-line);
  background: var(--g-surface);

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
  font-size: 14px;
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
  font-size: 15px;
  font-weight: 800;
}

.crossword-result__review-clue {
  color: var(--g-muted);
  font-size: 13px;
}

.crossword-result__again {
  @include play-action;
  margin-top: 6px;
}
</style>
