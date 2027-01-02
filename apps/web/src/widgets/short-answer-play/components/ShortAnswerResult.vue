<template>
  <div v-if="store.result" class="short-answer-result">
    <div class="short-answer-result__summary">
      <h1 ref="heading" class="short-answer-result__title" tabindex="-1">
        {{ t('play.shortAnswer.finished', { title: store.title }) }}
      </h1>
      <p v-if="store.timedOut" class="short-answer-result__note">{{ t('play.shortAnswer.timedOutNote') }}</p>
      <p class="short-answer-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <PlayResultGrade :result="store.result" class="short-answer-result__grade" />
      <p class="short-answer-result__stat">
        {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
      </p>
      <p v-if="store.timer.mode === 'stopwatch' && store.elapsedSeconds !== null" class="short-answer-result__stat">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="short-answer-result__again" type="button" :disabled="store.busy" @click="store.start()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.review" class="short-answer-result__review">
      <h2 class="short-answer-result__review-title">{{ t('play.shortAnswer.reviewTitle') }}</h2>
      <ol class="short-answer-result__list">
        <li
          v-for="(item, index) in store.review"
          :key="index"
          class="short-answer-result__row"
          :class="item.correct ? 'short-answer-result__row--correct' : 'short-answer-result__row--wrong'"
        >
          <p class="short-answer-result__row-question">
            <span class="short-answer-result__row-num">{{ index + 1 }}.</span>
            {{ store.questions[index]?.text ?? '' }}
          </p>
          <p class="short-answer-result__row-answer">
            {{
              store.answers[index]
                ? t('play.shortAnswer.yourAnswer', { answer: store.answers[index] })
                : t('play.shortAnswer.noAnswer')
            }}
          </p>
          <p v-if="!item.correct" class="short-answer-result__row-right">
            {{ t('play.shortAnswer.correctAnswer', { answer: item.correctAnswer }) }}
          </p>
        </li>
      </ol>
    </div>
    <p v-else class="short-answer-result__hidden">{{ t('play.shortAnswer.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, PlayResultGrade } from '@/shared'
import { useShortAnswerPlayStore } from '../store'

const { t } = useI18n()
const store = useShortAnswerPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.short-answer-result {
  display: flex;
  flex-direction: column;
  margin-block: auto;
  padding-top: 8px;
  color: var(--g-text);
}

.short-answer-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.short-answer-result__title {
  margin: 0;
  border-radius: var(--radius-xs);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.short-answer-result__note {
  margin: 12px 0 0;
  color: var(--g-muted);
  font-size: var(--text-l);
  font-weight: 500;
  line-height: 1.4;
}

.short-answer-result__percent {
  margin: 12px 0 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-7xl);
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}

.short-answer-result__grade {
  margin: 16px 0 0;
  padding: 8px 20px;
  border-radius: var(--radius-pill);
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.short-answer-result__stat {
  margin: 12px 0 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.35;

  & + & {
    margin-top: 4px;
    color: var(--g-muted);
  }
}

.short-answer-result__again {
  @include play-action;

  margin-top: 20px;
}

.short-answer-result__review {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 24px;
}

.short-answer-result__review-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.short-answer-result__list {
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

.short-answer-result__row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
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

.short-answer-result__row-question {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.short-answer-result__row-num {
  margin-right: 4px;
  color: var(--g-muted);
}

.short-answer-result__row-answer,
.short-answer-result__row-right {
  margin: 0;
  font-size: var(--text-s);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.short-answer-result__row-right {
  font-weight: 700;
}

.short-answer-result__hidden {
  margin: 20px 0 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  text-align: center;
}
</style>
