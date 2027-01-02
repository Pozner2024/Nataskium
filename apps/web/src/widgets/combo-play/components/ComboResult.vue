<template>
  <div v-if="store.result" class="combo-result">
    <div class="combo-result__summary">
      <h1 ref="heading" class="combo-result__title" tabindex="-1">
        {{ t('play.combo.finished', { title: store.title }) }}
      </h1>
      <p v-if="store.timedOut" class="combo-result__note">{{ t('play.combo.timedOutNote') }}</p>
      <p class="combo-result__percent">{{ t('play.percent', { percent: store.result.percent }) }}</p>
      <PlayResultGrade :result="store.result" class="combo-result__grade" />
      <p class="combo-result__stat">
        {{ t('play.correctOf', { correct: store.result.correctCount, total: store.result.totalCount }) }}
      </p>
      <p v-if="store.timer.mode === 'stopwatch' && store.elapsedSeconds !== null" class="combo-result__stat">
        {{ t('play.timer.elapsed', { time: formatClock(store.elapsedSeconds) }) }}
      </p>
      <button class="combo-result__again" type="button" :disabled="store.busy" @click="store.start()">
        {{ t('play.again') }}
      </button>
    </div>

    <div v-if="store.review" class="combo-result__review">
      <h2 class="combo-result__review-title">{{ t('play.combo.reviewTitle') }}</h2>
      <ol class="combo-result__list">
        <li
          v-for="(item, index) in store.review"
          :key="index"
          class="combo-result__row"
          :class="item.correct ? 'combo-result__row--correct' : 'combo-result__row--wrong'"
        >
          <p class="combo-result__row-title">
            <span>{{ index + 1 }}. {{ blockPrompt(index) }}</span>
          </p>
          <p v-if="!item.correct" class="combo-result__row-right">
            {{ reviewRightText(item, index) }}
          </p>
        </li>
      </ol>
    </div>
    <p v-else class="combo-result__hidden">{{ t('play.combo.hidden') }}</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import type { PlayComboReviewItem } from '@/entities/combo'
import { formatClock } from '@/features/play-session'
import { focusInPlace, PlayResultGrade } from '@/shared'
import { useComboPlayStore } from '../store'

const { t } = useI18n()
const store = useComboPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')

function blockPrompt(index: number): string {
  const block = store.blocks[index]
  if (!block) return ''
  if (block.kind === 'quiz') return block.text
  if (block.kind === 'truefalse') return block.statement
  if (block.kind === 'shortanswer') return block.text
  if (block.kind === 'anagram') return block.hint || t('gameTypes.anagram.name')
  if (block.kind === 'missingletters') return block.hint || block.segments.join('_')
  return block.prompt || t('gameTypes.rankorder.name')
}

function reviewRightText(item: PlayComboReviewItem, index: number): string {
  if (item.kind === 'truefalse') {
    return t('play.shortAnswer.correctAnswer', { answer: t(item.rightAnswer ? 'play.trueFalse.yes' : 'play.trueFalse.no') })
  }
  if (item.kind === 'shortanswer') {
    return t('play.shortAnswer.correctAnswer', { answer: item.correctAnswer })
  }
  if (item.kind === 'anagram') {
    return t('play.shortAnswer.correctAnswer', { answer: item.rightWord })
  }
  if (item.kind === 'missingletters') {
    const block = store.blocks[index]
    if (block?.kind === 'missingletters') {
      let word = ''
      for (let i = 0; i < block.segments.length; i++) {
        word += block.segments[i] ?? ''
        if (i < item.correctAnswers.length) word += item.correctAnswers[i] ?? ''
      }
      return t('play.shortAnswer.correctAnswer', { answer: word })
    }
    return t('play.shortAnswer.correctAnswer', { answer: item.correctAnswers.join(', ') })
  }
  if (item.kind === 'rankorder') {
    return t('play.shortAnswer.correctAnswer', { answer: item.correctOrder.join(' → ') })
  }
  const block = store.blocks[index]
  if (block?.kind === 'quiz') {
    const labels = item.correctOptions.map((optIdx) => block.options[optIdx]?.text ?? '').filter(Boolean)
    if (labels.length > 0) return t('play.shortAnswer.correctAnswer', { answer: labels.join(', ') })
  }
  return ''
}

onMounted(() => focusInPlace(heading.value))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.combo-result {
  display: flex;
  flex-direction: column;
  margin-block: auto;
  padding-top: 8px;
  color: var(--g-text);
}

.combo-result__summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.combo-result__title {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.combo-result__note {
  margin: 12px 0 0;
  color: var(--g-muted);
  font-size: var(--text-m);
}

.combo-result__percent {
  margin: 12px 0 0;
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-7xl);
  font-weight: 700;
  line-height: 1.1;
}

.combo-result__grade {
  margin: 16px 0 0;
  padding: 8px 20px;
  border-radius: var(--radius-pill);
  background: var(--g-ok-soft);
  box-shadow: inset 0 0 0 2px var(--g-ok);
  font-size: var(--text-2xl);
  font-weight: 700;
}

.combo-result__stat {
  margin: 12px 0 0;
  font-size: var(--text-l);
  font-weight: 600;
}

.combo-result__again {
  @include play-action;

  margin-top: 20px;
}

.combo-result__review {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 24px;
}

.combo-result__review-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.combo-result__list {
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

.combo-result__row {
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

.combo-result__row-title,
.combo-result__row-right {
  margin: 0;
  font-size: var(--text-s);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.combo-result__row-title {
  font-weight: 600;
}

.combo-result__row-right {
  font-weight: 700;
}

.combo-result__hidden {
  margin: 20px 0 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  text-align: center;
}
</style>
