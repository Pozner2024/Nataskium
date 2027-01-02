<template>
  <form class="words-play-stage" novalidate @submit.prevent="onFormSubmit">
    <div class="words-play-stage__card">
      <img
        v-if="item.imageUrl && !isImageBroken"
        class="words-play-stage__image"
        :src="item.imageUrl"
        alt=""
        @error="isImageBroken = true"
      >
      <p v-if="item.hint" class="words-play-stage__hint">{{ item.hint }}</p>

      <div class="words-play-stage__word" role="group" :aria-label="t('missingLettersPlay.wordAria')">
        <span
          v-for="(token, tokenIndex) in wordTokens"
          :key="tokenIndex"
          class="words-play-stage__chunk"
        >
          <template v-for="(part, partIndex) in token" :key="partIndex">
            <span v-if="part.kind === 'text'" class="words-play-stage__text">{{ part.text }}</span>

            <span
              v-else-if="checkState !== null"
              class="words-play-stage__checked"
              :class="
                checkState.results[part.gapIndex]
                  ? 'words-play-stage__checked--correct'
                  : 'words-play-stage__checked--wrong'
              "
            >
              <span v-if="!checkState.results[part.gapIndex] && answers[part.gapIndex]" class="words-play-stage__wrong-answer">
                {{ answers[part.gapIndex] }}
              </span>
              <span>{{ checkState.correctAnswers[part.gapIndex] }}</span>
            </span>

            <input
              v-else-if="answerMode === 'keyboard'"
              :ref="(el) => setInputRef(part.gapIndex, el)"
              :value="answers[part.gapIndex] ?? ''"
              class="words-play-stage__input"
              type="text"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="next"
              :maxlength="MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH"
              :style="{ width: inputWidth(answers[part.gapIndex] ?? '') }"
              :aria-label="t('missingLettersPlay.gapAria', { n: part.gapIndex + 1 })"
              :disabled="!canAnswer"
              @input="onKeyboardInput(part.gapIndex, ($event.target as HTMLInputElement).value)"
              @keydown.enter.prevent="onKeyboardEnter(part.gapIndex)"
            >

            <button
              v-else
              ref="slots"
              type="button"
              class="words-play-stage__slot"
              :class="{
                'words-play-stage__slot--active': activeGap === part.gapIndex && canAnswer,
                'words-play-stage__slot--filled': Boolean(answers[part.gapIndex]),
              }"
              :aria-pressed="activeGap === part.gapIndex"
              :aria-label="t('missingLettersPlay.gapValueAria', { n: part.gapIndex + 1, value: answers[part.gapIndex] || t('missingLettersPlay.gapEmpty') })"
              :disabled="!canAnswer"
              @click="activeGap = part.gapIndex"
            >
              {{ answers[part.gapIndex] || '·' }}
            </button>
          </template>
        </span>
      </div>
    </div>

    <div
      v-if="answerMode === 'choices' && checkState === null && canAnswer && activeChoices.length > 0"
      class="words-play-stage__choices"
      role="group"
      :aria-label="t('missingLettersPlay.choicesAria', { n: activeGap + 1 })"
    >
      <p v-if="gapCount > 1" class="words-play-stage__choices-label">
        {{ t('missingLettersPlay.activeGapLabel', { current: activeGap + 1, total: gapCount }) }}
      </p>
      <div class="words-play-stage__choices-grid">
        <button
          v-for="option in activeChoices"
          :key="option"
          type="button"
          class="words-play-stage__choice"
          :class="{ 'words-play-stage__choice--selected': answers[activeGap] === option }"
          :aria-pressed="answers[activeGap] === option"
          @click="chooseOption(option, $event)"
        >
          {{ option }}
        </button>
      </div>
    </div>

    <div v-if="checkState !== null" class="words-play-stage__feedback" role="status">
      <p
        class="words-play-stage__verdict"
        :class="allCorrect ? 'words-play-stage__verdict--correct' : 'words-play-stage__verdict--wrong'"
      >
        {{ allCorrect ? t('missingLettersPlay.verdictCorrect') : t('missingLettersPlay.verdictWrong') }}
      </p>
      <button
        v-if="canAdvance && !advancing"
        ref="nextButton"
        type="button"
        class="words-play-stage__action"
        @click="emit('advance')"
      >
        {{ isLast ? t('missingLettersPlay.showResult') : t('missingLettersPlay.nextWord') }}
      </button>
    </div>

    <div v-else-if="canAnswer && answerMode === 'keyboard'" class="words-play-stage__actions">
      <button
        type="submit"
        class="words-play-stage__action"
        :disabled="!isAllFilled || busy"
      >
        {{ showAnswers ? t('missingLettersPlay.check') : isLast ? t('missingLettersPlay.finish') : t('missingLettersPlay.nextWord') }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import {
  MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH,
  type MissingLettersAnswerMode,
  type PlayMissingLettersWordItem,
} from '@nataskium/shared/schemas'
import { computed, nextTick, ref, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import { focusInPlace } from '@/shared'
import type { WordCheckState } from '../types'

type InlinePart = { kind: 'text'; text: string } | { kind: 'gap'; gapIndex: number }

const props = defineProps<{
  item: PlayMissingLettersWordItem
  answerMode: MissingLettersAnswerMode
  answers: readonly string[]
  checkState: WordCheckState | null
  showAnswers: boolean
  isLast: boolean
  canAnswer: boolean
  canAdvance: boolean
  advancing: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  updateAnswer: [gapIndex: number, value: string]
  selectOption: []
  submit: []
  advance: []
}>()

const { t } = useI18n()
const isImageBroken = ref(false)
const activeGap = ref(0)
const slotButtons = useTemplateRef<HTMLButtonElement[]>('slots')
const inputRefs = ref<(HTMLInputElement | null)[]>([])
const nextButton = useTemplateRef<HTMLButtonElement>('nextButton')

const gapCount = computed(() => Math.max(0, props.item.segments.length - 1))
const isAllFilled = computed(
  () => gapCount.value > 0 && props.answers.slice(0, gapCount.value).every((val) => val.trim().length > 0),
)
const allCorrect = computed(() => props.checkState !== null && props.checkState.results.every(Boolean))
const activeChoices = computed(() => props.item.choices?.[activeGap.value] ?? [])

// Группируем сегменты и пропуски в неразрывные токены по пробелам, чтобы слова не рвались на пропуске
const wordTokens = computed<InlinePart[][]>(() => {
  const tokens: InlinePart[][] = [[]]
  const segments = props.item.segments

  segments.forEach((segment, index) => {
    if (segment.length > 0) {
      const pieces = segment.split(/(\s+)/)
      for (const piece of pieces) {
        if (piece.length === 0) continue
        if (/^\s+$/.test(piece)) {
          tokens.push([{ kind: 'text', text: piece }])
          tokens.push([])
        } else {
          tokens[tokens.length - 1]!.push({ kind: 'text', text: piece })
        }
      }
    }
    if (index < segments.length - 1) {
      tokens[tokens.length - 1]!.push({ kind: 'gap', gapIndex: index })
    }
  })

  return tokens.filter((token) => token.length > 0)
})

watch(
  () => props.item,
  () => {
    isImageBroken.value = false
    activeGap.value = 0
    inputRefs.value = []
  },
)

watch(
  () => props.checkState,
  async (state) => {
    if (state !== null && props.canAdvance) {
      await nextTick()
      nextButton.value?.focus()
    }
  },
)

function setInputRef(index: number, el: Element | ComponentPublicInstance | null): void {
  inputRefs.value[index] = el instanceof HTMLInputElement ? el : null
}

function inputWidth(value: string): string {
  const len = Math.max(2, [...value].length + 1)
  return `${Math.min(len * 0.95 + 1.2, 8.5)}ch`
}

function onKeyboardInput(gapIndex: number, value: string): void {
  emit('updateAnswer', gapIndex, value)
}

function onKeyboardEnter(gapIndex: number): void {
  const nextEmpty = props.answers.findIndex((val, idx) => idx > gapIndex && val.trim().length === 0)
  if (nextEmpty !== -1) {
    inputRefs.value[nextEmpty]?.focus()
    return
  }
  const anyEmpty = props.answers.findIndex((val) => val.trim().length === 0)
  if (anyEmpty !== -1) {
    inputRefs.value[anyEmpty]?.focus()
    return
  }
  emit('submit')
}

function chooseOption(option: string, event: MouseEvent): void {
  const currentGap = activeGap.value
  emit('selectOption')
  emit('updateAnswer', currentGap, option)
  const nextEmpty = props.answers.findIndex(
    (val, idx) => idx > currentGap && val.trim().length === 0,
  )
  if (nextEmpty !== -1) {
    void moveToGap(nextEmpty, event)
    return
  }
  const firstEmpty = props.answers.findIndex(
    (val, idx) => idx !== currentGap && val.trim().length === 0,
  )
  if (firstEmpty !== -1) {
    void moveToGap(firstEmpty, event)
    return
  }
  emit('submit')
}

// Нажатая буква исчезает вместе с фокусом: он переходит на следующий пропуск. После касания экран остаётся на месте
async function moveToGap(index: number, event: MouseEvent): Promise<void> {
  activeGap.value = index
  await nextTick()
  const slot = slotButtons.value?.[index]
  const isKeyboard = event.detail === 0
  if (isKeyboard) focusInPlace(slot)
  else slot?.focus({ preventScroll: true })
}

function onFormSubmit(): void {
  if (props.checkState !== null && props.canAdvance) {
    emit('advance')
    return
  }
  if (!isAllFilled.value || !props.canAnswer || props.busy) return
  emit('submit')
}

function focus(): void {
  if (!props.canAnswer) return
  if (props.answerMode === 'keyboard') {
    inputRefs.value[0]?.focus()
    return
  }
  // Кто листает слова стрелками, остаётся на стрелке: возвращаем только потерянный фокус
  if (document.activeElement === document.body) focusInPlace(slotButtons.value?.[0])
}

defineExpose({ focus })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.words-play-stage {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 22px;

  @include desktop {
    gap: 24px;
    margin-top: 28px;
  }
}

.words-play-stage__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 24px 18px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  text-align: center;

  @include tablet {
    gap: 18px;
    padding: 32px 28px;
  }

  @include desktop {
    gap: 22px;
    padding: 40px 44px;
  }

  :fullscreen & {
    @include desktop {
      padding: 48px 56px;
    }
  }
}

.words-play-stage__image {
  max-width: 100%;
  max-height: 200px;
  border-radius: var(--radius-m);
  object-fit: contain;

  @include tablet {
    max-height: 280px;
  }

  @include desktop {
    max-height: 340px;
  }
}

.words-play-stage__hint {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;

  @include tablet {
    font-size: var(--text-xl);
  }

  @include desktop {
    font-size: var(--text-2xl);
  }

  :fullscreen & {
    @include desktop {
      font-size: var(--text-3xl);
    }
  }
}

.words-play-stage__word {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  row-gap: 10px;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
  font-weight: 700;
  line-height: 1.4;
  color: var(--g-text);

  @include tablet {
    font-size: var(--text-5xl);
  }

  @include desktop {
    font-size: var(--text-6xl);
  }

  :fullscreen & {
    @include desktop {
      font-size: var(--text-7xl);
    }
  }
}

.words-play-stage__chunk {
  max-width: 100%;
  word-break: break-all;
}

.words-play-stage__text {
  white-space: break-spaces;
}

.words-play-stage__input {
  min-width: 48px;
  height: 46px;
  margin-inline: 8px;
  padding: 4px 8px;
  border: 2px solid var(--g-accent);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-night);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  text-align: center;

  @include tablet {
    min-width: 58px;
    height: 54px;
    font-size: var(--text-4xl);
  }

  @include desktop {
    min-width: 68px;
    height: 64px;
    margin-inline: 10px;
    border-radius: var(--radius-m);
    font-size: var(--text-5xl);
  }

  &:focus {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.65;
  }
}

.words-play-stage__slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 46px;
  margin-inline: 8px;
  padding: 4px 10px;
  border: 2px dashed var(--g-accent);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease,
    transform 0.15s ease;

  @include tablet {
    min-width: 54px;
    min-height: 54px;
    font-size: var(--text-4xl);
  }

  @include desktop {
    min-width: 64px;
    min-height: 64px;
    margin-inline: 10px;
    padding: 6px 14px;
    border-radius: var(--radius-m);
    font-size: var(--text-5xl);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &--filled {
    border-style: solid;
    background: var(--g-surface);
    color: var(--g-text);
  }

  &--active {
    border-style: solid;
    border-color: var(--g-accent);
    background: var(--g-accent);
    color: var(--g-on-accent);
    transform: translateY(-1px);
  }

  &:disabled {
    cursor: default;
  }
}

.words-play-stage__checked {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-inline: 8px;
  padding: 4px 10px;
  border-radius: var(--radius-s);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.1;

  @include tablet {
    font-size: var(--text-4xl);
  }

  @include desktop {
    margin-inline: 10px;
    padding: 6px 14px;
    border-radius: var(--radius-m);
    font-size: var(--text-5xl);
  }

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 2px var(--g-ok);
    color: var(--g-text);
    animation: ml-letter-pop 0.52s cubic-bezier(0.22, 1.4, 0.36, 1) both;
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 2px var(--g-bad);
    color: var(--g-text);
  }
}

@keyframes ml-letter-pop {
  0% {
    transform: translateY(3px) scale(0.75);
    box-shadow:
      inset 0 0 0 2px var(--g-ok),
      0 0 0 0 rgb(var(--rgb-green) / 0.55);
  }

  55% {
    transform: translateY(-4px) scale(1.16);
    box-shadow:
      inset 0 0 0 2px var(--g-ok),
      0 0 0 10px rgb(var(--rgb-green) / 0);
  }

  100% {
    transform: translateY(0) scale(1);
    box-shadow:
      inset 0 0 0 2px var(--g-ok),
      0 0 0 0 rgb(var(--rgb-green) / 0);
  }
}

.words-play-stage__wrong-answer {
  text-decoration: line-through;
  opacity: 0.65;
  font-size: var(--text-l);
}

.words-play-stage__choices {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.words-play-stage__choices-label {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 600;

  @include desktop {
    font-size: var(--text-l);
  }
}

.words-play-stage__choices-grid {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  width: 100%;

  @include desktop {
    gap: 14px;
  }
}

.words-play-stage__choice {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 72px;
  min-height: 52px;
  padding: 8px 18px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    transform 0.12s ease;

  @include tablet {
    min-width: 84px;
    min-height: 58px;
    padding: 10px 22px;
    font-size: var(--text-3xl);
  }

  @include desktop {
    min-width: 96px;
    min-height: 64px;
    padding: 12px 28px;
    font-size: var(--text-4xl);
  }

  @media (hover: hover) {
    &:hover {
      border-color: var(--g-accent);
    }
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &--selected {
    border-color: var(--g-accent);
    background: var(--g-accent);
    color: var(--g-on-accent);
  }
}

.words-play-stage__feedback,
.words-play-stage__actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.words-play-stage__verdict {
  margin: 0;
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  font-size: var(--text-m);
  font-weight: 700;

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-ok);
    animation: ml-verdict-in 0.32s ease both;
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-bad);
  }
}

@keyframes ml-verdict-in {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.94);
  }

  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.words-play-stage__action {
  @include play-action;
  max-width: 320px;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

@media (prefers-reduced-motion: reduce) {
  .words-play-stage__slot,
  .words-play-stage__choice {
    transition: none;
  }

  .words-play-stage__checked--correct,
  .words-play-stage__verdict--correct {
    animation: none;
  }
}
</style>
