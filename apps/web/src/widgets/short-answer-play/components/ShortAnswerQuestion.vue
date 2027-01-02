<template>
  <div class="short-answer-question">
    <div class="short-answer-question__card">
      <img
        v-if="imageUrl && !isImageBroken"
        class="short-answer-question__image"
        :src="imageUrl"
        alt=""
        @error="isImageBroken = true"
      >
      <p ref="heading" class="short-answer-question__text" tabindex="-1">{{ text }}</p>
    </div>

    <form class="short-answer-question__form" @submit.prevent="onSubmit">
      <label class="short-answer-question__sr-only" for="short-answer-input">
        {{ t('play.shortAnswer.inputLabel') }}
      </label>
      <input
        id="short-answer-input"
        ref="input"
        v-model="draft"
        class="short-answer-question__input"
        :class="{
          'short-answer-question__input--correct': checkState?.correct === true,
          'short-answer-question__input--wrong': checkState?.correct === false,
        }"
        type="text"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="send"
        :maxlength="SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH"
        :placeholder="t('play.shortAnswer.placeholder')"
        :disabled="disabled"
      >
      <button
        class="short-answer-question__submit"
        type="submit"
        :disabled="disabled || draft.trim() === ''"
      >
        {{ t('play.shortAnswer.submit') }}
      </button>
    </form>

    <div
      v-if="checkState !== null"
      class="short-answer-question__feedback"
      :class="checkState.correct ? 'short-answer-question__feedback--correct' : 'short-answer-question__feedback--wrong'"
    >
      <p class="short-answer-question__verdict">
        {{ t(checkState.correct ? 'play.shortAnswer.verdictCorrect' : 'play.shortAnswer.verdictWrong') }}
      </p>
      <p v-if="!checkState.correct && checkState.correctAnswer" class="short-answer-question__right">
        {{ t('play.shortAnswer.correctAnswer', { answer: checkState.correctAnswer }) }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH } from '@nataskium/shared/schemas'
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from '#imports'
import { focusInPlace } from '@/shared'
import type { ShortAnswerCheckState } from '../types'

const props = defineProps<{
  text: string
  imageUrl: string | null
  savedAnswer: string | null
  checkState: ShortAnswerCheckState | null
  disabled: boolean
}>()

const emit = defineEmits<{
  submit: [answer: string]
}>()

const { t } = useI18n()
const draft = ref(props.savedAnswer ?? '')
const isImageBroken = ref(false)
const heading = useTemplateRef<HTMLElement>('heading')
const input = useTemplateRef<HTMLInputElement>('input')

watch(
  () => [props.text, props.imageUrl, props.savedAnswer],
  () => {
    draft.value = props.savedAnswer ?? ''
    isImageBroken.value = false
  },
)

function onSubmit(): void {
  if (props.disabled) return
  const trimmed = draft.value.trim()
  if (trimmed === '') return
  emit('submit', trimmed)
}

function focus(): void {
  if (!props.disabled && input.value) {
    input.value.focus()
    return
  }
  focusInPlace(heading.value)
}

defineExpose({ focus })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.short-answer-question {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 22px;

  @include tablet {
    gap: 18px;
  }

  @include desktop {
    gap: 24px;
    margin-top: 28px;
  }
}

.short-answer-question__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 20px 18px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  text-align: center;

  @include tablet {
    min-height: 180px;
    gap: 18px;
    padding: 28px 32px;
  }

  @include desktop {
    min-height: 220px;
    gap: 22px;
    padding: 36px 44px;
  }

  :fullscreen & {
    @include desktop {
      min-height: 260px;
      padding: 44px 52px;
    }
  }
}

.short-answer-question__image {
  display: block;
  max-width: 100%;
  max-height: 220px;
  border-radius: var(--radius-m);
  object-fit: contain;

  @include tablet {
    max-height: 300px;
  }

  @include desktop {
    max-height: 380px;
  }
}

.short-answer-question__text {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
  white-space: pre-line;

  @include tablet {
    font-size: var(--text-3xl);
  }

  @include desktop {
    font-size: var(--text-5xl);
  }

  :fullscreen & {
    @include desktop {
      font-size: var(--text-6xl);
    }
  }
}

.short-answer-question__form {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include tablet {
    flex-direction: row;
    align-items: stretch;
    gap: 12px;
  }
}

.short-answer-question__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.short-answer-question__input {
  width: 100%;
  min-height: 52px;
  padding: 12px 16px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;

  @include tablet {
    flex: 1;
    min-width: 0;
    min-height: 56px;
    padding: 14px 18px;
    font-size: var(--text-l);
  }

  @include desktop {
    min-height: 64px;
    padding: 16px 22px;
    font-size: var(--text-2xl);
  }

  :fullscreen & {
    @include desktop {
      min-height: 72px;
      font-size: var(--text-3xl);
    }
  }

  &::placeholder {
    color: var(--g-muted);
    font-weight: 400;
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
    border-color: var(--g-accent);
  }

  &:disabled {
    opacity: 0.85;
  }

  &--correct {
    border-color: var(--g-ok);
    background: var(--g-ok-soft);
  }

  &--wrong {
    border-color: var(--g-bad);
    background: var(--g-bad-soft);
  }
}

.short-answer-question__submit {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 52px;
  padding: 12px 24px;
  border: var(--g-action-border, 0);
  border-radius: var(--radius-pill);
  background: var(--g-action);
  color: var(--g-action-text);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;
  cursor: pointer;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      box-shadow: 0 0 0 3px var(--g-action-ring, rgb(var(--rgb-orange) / 0.35));
    }
  }

  @include tablet {
    flex: none;
    width: auto;
    min-width: 168px;
    min-height: 56px;
    padding: 12px 28px;
  }

  @include desktop {
    min-width: 200px;
    min-height: 64px;
    padding: 14px 36px;
    font-size: var(--text-xl);
  }

  :fullscreen & {
    @include desktop {
      min-width: 220px;
      min-height: 72px;
      font-size: var(--text-2xl);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.short-answer-question__feedback {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--radius-m);
  text-align: center;

  @include tablet {
    padding: 16px 20px;
  }

  @include desktop {
    padding: 20px 24px;
  }

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 2px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 2px var(--g-bad);
  }
}

.short-answer-question__verdict {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 700;

  @include tablet {
    font-size: var(--text-l);
  }

  @include desktop {
    font-size: var(--text-2xl);
  }
}

.short-answer-question__right {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 600;

  @include tablet {
    font-size: var(--text-l);
  }

  @include desktop {
    font-size: var(--text-xl);
  }
}
</style>
