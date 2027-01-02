<template>
  <div v-if="store.result" class="fill-blanks-result" :class="{ 'fill-blanks-result--with-review': store.review !== null }">
    <div class="fill-blanks-result__summary">
      <h1 ref="heading" class="fill-blanks-result__title" tabindex="-1">{{ t('fillBlanksPlay.result.finished', { title: store.title }) }}</h1>
      <p v-if="store.timedOut" class="fill-blanks-result__note">{{ t('fillBlanksPlay.result.timedOutNote') }}</p>
      <p class="fill-blanks-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <PlayResultGrade :result="store.result" class="fill-blanks-result__grade" />
      <p class="fill-blanks-result__stat">
        {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
      </p>
      <p v-if="store.timer.mode === 'stopwatch' && store.elapsedSeconds !== null" class="fill-blanks-result__stat">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="fill-blanks-result__again" type="button" :disabled="store.busy" @click="store.load()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.review" class="fill-blanks-result__review">
      <h2 class="fill-blanks-result__review-title">{{ t('fillBlanksPlay.result.reviewTitle') }}</h2>
      <p class="fill-blanks-result__legend">{{ t('fillBlanksPlay.result.legend') }}</p>
      <div class="fill-blanks-result__passage">
        <p class="fill-blanks-result__passage-text">
          <template v-for="(segment, index) in store.segments" :key="index">
            <template v-if="segment">{{ segment }}</template>
            <ReviewBlank
              v-if="index < store.review.blanks.length"
              :number="index + 1"
              :answer="answerAt(index)"
              :correct="store.review.results[index] ?? false"
              :right="store.review.blanks[index] ?? ''"
            />
          </template>
        </p>
      </div>
    </div>
    <p v-else class="fill-blanks-result__hidden">{{ t('fillBlanksPlay.result.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { formatClock } from '@/features/play-session'
import { focusInPlace, PlayResultGrade } from '@/shared'
import { useFillBlanksPlayStore } from '../store'
import ReviewBlank from './ReviewBlank.vue'

const { t } = useI18n()
const store = useFillBlanksPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

function answerAt(index: number): string | null {
  const word = store.placements[index] ?? null
  return word === null ? null : (store.words[word] ?? null)
}

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

// Итог лежит на фоне проигрывателя. Десктоп: сводка слева (липнет), разбор текста справа
.fill-blanks-result {
  display: flex;
  flex-direction: column;
  margin-block: auto;
  padding-top: 8px;
  color: var(--g-text);

  @include tablet-or-phone-landscape {
    padding: 24px 24px 28px;
  }

  &--with-review {
    @include desktop {
      display: grid;
      grid-template-columns: 300px minmax(0, 1fr);
      gap: 32px;
      align-items: start;
      padding: 32px 24px;
    }
  }
}

.fill-blanks-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;

  @include tablet-or-phone-landscape {
    width: 100%;
    max-width: 520px;
    margin: 0 auto 8px;
  }

  .fill-blanks-result--with-review & {
    @include desktop {
      position: sticky;
      top: 16px;
      max-width: none;
      margin: 0;
      padding: 24px 16px;
      border-radius: var(--radius-l);
      background: var(--g-surface);
      box-shadow: inset 0 0 0 1px var(--g-divider);
    }
  }
}

.fill-blanks-result__title {
  margin: 0;
  border-radius: var(--radius-xs);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.fill-blanks-result__note {
  margin: 12px 0 0;
  color: var(--g-muted);
  font-size: var(--text-l);
  font-weight: 500;
  line-height: 1.4;
}

.fill-blanks-result__percent {
  margin: 12px 0 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-7xl);
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}

.fill-blanks-result__grade {
  margin: 16px 0 0;
  padding: 10px 24px;
  border-radius: var(--radius-pill);
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
}

.fill-blanks-result__stat {
  margin: 14px 0 0;
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.35;

  & + & {
    margin-top: 4px;
    color: var(--g-muted);
  }
}

.fill-blanks-result__again {
  @include play-action;

  min-height: 60px;
  margin-top: 28px;
  font-size: var(--text-xl);

  &:disabled {
    cursor: progress;
  }
}

.fill-blanks-result__hidden {
  margin: 16px 0 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  line-height: 1.4;
  text-align: center;
}

.fill-blanks-result__review-title {
  margin: 32px 0 4px;
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;

  @include desktop {
    margin-top: 0;
  }
}

.fill-blanks-result__legend {
  margin: 0 0 14px;
  color: var(--g-muted);
  font-size: var(--text-m);
  line-height: 1.4;
}

.fill-blanks-result__passage {
  padding: 16px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-divider);

  @include tablet-or-phone-landscape {
    padding: 20px 24px;
  }
}

.fill-blanks-result__passage-text {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-l);
  font-weight: 500;
  line-height: 2.5;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  @include hyphenate-long-words;
}
</style>
