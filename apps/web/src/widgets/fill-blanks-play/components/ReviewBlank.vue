<template>
  <span class="review-blank" :class="`review-blank--${state}`">
    <span class="review-blank__sr-only">{{ t('fillBlanksPlay.blankNumber', { number }) }}</span>
    <span class="review-blank__pill">
      <span class="review-blank__mark">
        <i aria-hidden="true">{{ MARKS[state] }}</i>
        <span class="review-blank__sr-only">{{ t(`fillBlanksPlay.result.${state}`) }}</span>
      </span>
      <span v-if="answer !== null" class="review-blank__answer">
        <span class="review-blank__sr-only">{{ t('fillBlanksPlay.result.yourAnswer') }}</span>
        {{ answer }}
      </span>
      <span v-else class="review-blank__answer review-blank__answer--none">{{ t('fillBlanksPlay.result.noAnswer') }}</span>
    </span>
    <span v-if="state !== 'correct'" class="review-blank__right">
      {{ t('fillBlanksPlay.result.rightAnswer') }} <strong class="review-blank__right-word">{{ right }}</strong>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'

const MARKS = { correct: '✓', wrong: '✗', empty: '–' } as const

const props = defineProps<{
  number: number
  // Слово ученика; null — не поставлено
  answer: string | null
  correct: boolean
  // Правильное слово — из review сервера
  right: string
}>()

const { t } = useI18n()

const state = computed(() => {
  if (props.answer === null) return 'empty'
  return props.correct ? 'correct' : 'wrong'
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

$review-margin-inline: 3px;

.review-blank {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  max-width: calc(100% - 2 * #{$review-margin-inline});
  margin: 4px $review-margin-inline;
  vertical-align: middle;
}

.review-blank__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.review-blank__pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-height: 36px;
  padding: 4px 10px;
  border: 2px solid var(--g-ok);
  border-radius: var(--radius-s);
  background: var(--g-ok-soft);
  color: var(--g-text);
  line-height: 1.3;

  .review-blank--wrong & {
    border-color: var(--g-bad);
    background: var(--g-bad-soft);
  }

  .review-blank--empty & {
    border-style: dashed;
    border-color: var(--g-line);
    background: var(--g-surface);
  }
}

// Верность пропуска — значок, слово и рамка, не только цвет
.review-blank__mark {
  display: inline-flex;
  flex: none;
  align-items: center;

  i {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--g-ok);
    color: var(--g-on-ok);
    font-size: var(--text-xs);
    font-style: normal;
    font-weight: 800;

    .review-blank--wrong & {
      background: var(--g-bad);
      color: var(--g-on-bad);
    }

    .review-blank--empty & {
      background: var(--g-muted);
      color: var(--g-sticky);
    }
  }
}

.review-blank__answer {
  min-width: 0;
  font-size: var(--text-m);
  font-weight: 700;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;

  &--none {
    color: var(--g-muted);
    font-size: var(--text-s);
    font-weight: 600;
  }
}

.review-blank__right {
  max-width: 100%;
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.review-blank__right-word {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--g-ok-soft);
  color: var(--g-text);
  font-weight: 700;
}
</style>
