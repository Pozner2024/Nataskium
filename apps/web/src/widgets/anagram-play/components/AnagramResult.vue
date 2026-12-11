<template>
  <div v-if="store.result" class="anagram-result" :class="{ 'anagram-result--with-review': store.review !== null }">
    <div class="anagram-result__summary">
      <h1 ref="heading" class="anagram-result__title" tabindex="-1">
        {{ t('anagramPlay.result.finished', { title: store.title }) }}
      </h1>
      <p v-if="store.timedOut" class="anagram-result__note">{{ t('anagramPlay.result.timedOutNote') }}</p>
      <p class="anagram-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <p v-if="store.result.grade !== null" class="anagram-result__grade">{{ t('play.grade', { grade: formatGradeLabel(store.result.grade, t) }) }}</p>
      <p class="anagram-result__stat">
        {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
      </p>
      <p v-if="store.timer.mode === 'stopwatch' && store.elapsedSeconds !== null" class="anagram-result__stat">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="anagram-result__again" type="button" :disabled="store.busy" @click="store.load()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.review" class="anagram-result__review">
      <h2 class="anagram-result__review-title">{{ t('anagramPlay.result.reviewTitle') }}</h2>
      <ul class="anagram-result__list">
        <li
          v-for="(entry, index) in store.review"
          :key="index"
          class="anagram-result__item"
          :class="entry.correct ? 'anagram-result__item--ok' : 'anagram-result__item--wrong'"
        >
          <div class="anagram-result__item-head">
            <span class="anagram-result__mark" aria-hidden="true">{{ entry.correct ? '✓' : '✗' }}</span>
            <p class="anagram-result__word">{{ entry.rightWord }}</p>
          </div>
          <p v-if="store.items[index]?.hint" class="anagram-result__detail">
            {{ store.items[index]?.hint }}
          </p>
          <p v-if="!entry.correct" class="anagram-result__detail">
            {{
              store.answers[index] === null
                ? t('anagramPlay.result.skipped')
                : t('anagramPlay.result.yourAnswer', { word: store.answers[index] })
            }}
          </p>
        </li>
      </ul>
    </div>
    <p v-else class="anagram-result__hidden">{{ t('anagramPlay.result.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, formatGradeLabel } from '@/shared'
import { useAnagramPlayStore } from '../store'

const { t } = useI18n()
const store = useAnagramPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.anagram-result {
  display: flex;
  flex-direction: column;
  padding-top: 8px;
  color: var(--g-text);

  @include tablet {
    padding: 8px 0 12px;
  }

  &--with-review {
    @include desktop {
      display: grid;
      grid-template-columns: 300px minmax(0, 1fr);
      gap: 32px;
      align-items: start;
    }
  }
}

.anagram-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;

  @include tablet {
    width: 100%;
    max-width: 520px;
    margin: 0 auto 8px;
  }

  .anagram-result--with-review & {
    @include desktop {
      position: sticky;
      top: 16px;
      max-width: none;
      margin: 0;
      padding: 24px 16px;
      border-radius: 20px;
      background: var(--g-surface);
      box-shadow: inset 0 0 0 1px var(--g-divider);
    }
  }
}

.anagram-result__title {
  margin: 0;
  border-radius: 8px;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.anagram-result__note {
  margin: 12px 0 0;
  color: var(--g-muted);
  font-size: 17px;
  font-weight: 500;
  line-height: 1.4;
}

.anagram-result__percent {
  margin: 12px 0 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: 68px;
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;

  @include tablet {
    font-size: 60px;
  }
}

.anagram-result__grade {
  margin: 16px 0 0;
  padding: 10px 24px;
  border-radius: 999px;
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
}

.anagram-result__stat {
  margin: 14px 0 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.35;

  & + & {
    margin-top: 4px;
    color: var(--g-muted);
  }
}

.anagram-result__again {
  @include play-action;

  min-height: 60px;
  margin-top: 28px;
  font-size: 20px;

  &:disabled {
    cursor: progress;
  }
}

.anagram-result__hidden {
  margin: 16px 0 0;
  color: var(--g-muted);
  font-size: 16px;
  line-height: 1.4;
  text-align: center;
}

.anagram-result__review-title {
  margin: 32px 0 12px;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;

  @include desktop {
    margin-top: 0;
  }
}

.anagram-result__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}

.anagram-result__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 2px solid var(--g-divider);
  border-radius: 16px;
  background: var(--g-surface);
}

.anagram-result__item--ok {
  border-color: var(--g-ok);
  background: var(--g-ok-soft);
}

.anagram-result__item--wrong {
  border-color: var(--g-bad);
  background: var(--g-bad-soft);
}

.anagram-result__item-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.anagram-result__mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--g-ok);
  color: var(--color-white);
  font-size: 14px;
  font-weight: 700;
  line-height: 1;

  .anagram-result__item--wrong & {
    background: var(--g-bad);
  }
}

.anagram-result__word {
  margin: 0;
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.anagram-result__detail {
  margin: 0;
  color: var(--g-muted);
  font-size: 15px;
  line-height: 1.35;
}
</style>
