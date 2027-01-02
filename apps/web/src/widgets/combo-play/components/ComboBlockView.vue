<template>
  <div class="combo-block-view">
    <template v-if="block.kind === 'quiz'">
      <div class="combo-block-view__card">
        <img v-if="block.imageUrl" class="combo-block-view__image" :src="block.imageUrl" alt="">
        <p ref="heading" class="combo-block-view__text" tabindex="-1">{{ block.text }}</p>
      </div>
      <p v-if="block.selectCount > 1" class="combo-block-view__hint">
        {{ t('play.selectHint', { count: block.selectCount }) }}
      </p>
      <div class="combo-block-view__options">
        <button
          v-for="(option, optIndex) in block.options"
          :key="optIndex"
          class="combo-block-view__option"
          :class="quizOptionClass(optIndex)"
          type="button"
          :aria-pressed="isQuizChosen(optIndex)"
          :aria-label="imageOptionLabel(option, optIndex)"
          :disabled="disabled"
          @click="toggleQuizOption(optIndex)"
        >
          <img v-if="option.imageUrl" class="combo-block-view__option-image" :src="option.imageUrl" alt="">
          <span v-if="option.text">{{ option.text }}</span>
          <template v-if="quizMark(optIndex)">
            <span class="combo-block-view__mark" aria-hidden="true">{{ quizMark(optIndex)!.symbol }}</span>
            <span class="combo-block-view__sr-only">{{ t(quizMark(optIndex)!.label) }}</span>
          </template>
        </button>
      </div>
    </template>

    <template v-else-if="block.kind === 'truefalse'">
      <div class="combo-block-view__card">
        <p ref="heading" class="combo-block-view__text" tabindex="-1">{{ block.statement }}</p>
      </div>
      <div class="combo-block-view__tf-buttons">
        <button
          class="combo-block-view__tf-button combo-block-view__tf-button--yes"
          :class="tfButtonClass(true)"
          type="button"
          :aria-pressed="isTfChosen(true)"
          :disabled="disabled"
          @click="emit('submit', { kind: 'truefalse', answer: true })"
        >
          {{ t('play.trueFalse.yes') }}
          <template v-if="tfMark(true)">
            <span class="combo-block-view__mark" aria-hidden="true">{{ tfMark(true)!.symbol }}</span>
            <span class="combo-block-view__sr-only">{{ t(tfMark(true)!.label) }}</span>
          </template>
        </button>
        <button
          class="combo-block-view__tf-button combo-block-view__tf-button--no"
          :class="tfButtonClass(false)"
          type="button"
          :aria-pressed="isTfChosen(false)"
          :disabled="disabled"
          @click="emit('submit', { kind: 'truefalse', answer: false })"
        >
          {{ t('play.trueFalse.no') }}
          <template v-if="tfMark(false)">
            <span class="combo-block-view__mark" aria-hidden="true">{{ tfMark(false)!.symbol }}</span>
            <span class="combo-block-view__sr-only">{{ t(tfMark(false)!.label) }}</span>
          </template>
        </button>
      </div>
    </template>

    <template v-else-if="block.kind === 'shortanswer'">
      <div class="combo-block-view__card">
        <img v-if="block.imageUrl" class="combo-block-view__image" :src="block.imageUrl" alt="">
        <p ref="heading" class="combo-block-view__text" tabindex="-1">{{ block.text }}</p>
      </div>
      <form class="combo-block-view__sa-form" @submit.prevent="submitShortAnswer">
        <input
          v-model="shortAnswerDraft"
          class="combo-block-view__input"
          type="text"
          autocomplete="off"
          spellcheck="false"
          :maxlength="SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH"
          :placeholder="t('play.shortAnswer.placeholder')"
          :aria-label="t('play.shortAnswer.inputLabel')"
          :disabled="disabled"
        >
        <button
          class="combo-block-view__submit"
          type="submit"
          :disabled="disabled || shortAnswerDraft.trim() === ''"
        >
          {{ t('play.shortAnswer.submit') }}
        </button>
      </form>
      <div
        v-if="checkState?.kind === 'shortanswer'"
        class="combo-block-view__feedback"
        :class="checkState.correct ? 'combo-block-view__feedback--correct' : 'combo-block-view__feedback--wrong'"
      >
        <p class="combo-block-view__verdict">
          {{ t(checkState.correct ? 'play.shortAnswer.verdictCorrect' : 'play.shortAnswer.verdictWrong') }}
        </p>
        <p v-if="!checkState.correct" class="combo-block-view__right">
          {{ t('play.shortAnswer.correctAnswer', { answer: checkState.correctAnswer }) }}
        </p>
      </div>
    </template>

    <template v-else-if="block.kind === 'anagram'">
      <div class="combo-block-view__card">
        <p ref="heading" class="combo-block-view__text" tabindex="-1">
          {{ block.hint || t('play.combo.anagramPrompt') }}
        </p>
      </div>
      <div class="combo-block-view__anagram-slots">
        <button
          v-for="(letterIndex, slotIndex) in anagramSlots"
          :key="`slot-${slotIndex}`"
          :ref="(el) => setSlotEl(slotIndex, el)"
          class="combo-block-view__tile"
          :class="{
            'combo-block-view__tile--placed': letterIndex !== null,
            'combo-block-view__tile--empty': letterIndex === null,
            'combo-block-view__tile--over': draggedLetter !== null && overSlotIndex === slotIndex,
            'combo-block-view__tile--ghost': draggedLetter?.fromSlot === slotIndex,
            'combo-block-view__tile--in-place': !checkState && isAnagramSlotInPlace(slotIndex, letterIndex),
            'combo-block-view__tile--ok': checkState?.kind === 'anagram' && checkState.correct,
            'combo-block-view__tile--wrong': checkState?.kind === 'anagram' && !checkState.correct,
          }"
          type="button"
          :aria-label="t('anagramPlay.slotLabel', { n: slotIndex + 1, letter: letterIndex === null ? t('anagramPlay.slotEmpty') : block.letters[letterIndex] })"
          :disabled="disabled || letterIndex === null"
          @pointerdown="onSlotPointerDown($event, letterIndex, slotIndex)"
          @click="onSlotClick(slotIndex)"
        >
          {{ letterIndex === null ? '' : block.letters[letterIndex] }}
        </button>
      </div>
      <div ref="anagramBank" class="combo-block-view__anagram-bank">
        <button
          v-for="(letter, letterIndex) in block.letters"
          :key="`bank-${letterIndex}`"
          class="combo-block-view__tile"
          :class="{
            'combo-block-view__tile--used': anagramSlots.includes(letterIndex),
            'combo-block-view__tile--ghost': draggedLetter?.fromSlot === null && draggedLetter.letterIndex === letterIndex,
          }"
          type="button"
          :disabled="disabled || anagramSlots.includes(letterIndex)"
          @pointerdown="onBankPointerDown($event, letterIndex)"
          @click="onBankClick(letterIndex)"
        >
          {{ letter }}
        </button>
      </div>
      <button
        ref="anagramSubmit"
        class="combo-block-view__submit"
        type="button"
        :disabled="disabled || !isAnagramComplete"
        @click="submitAnagram"
      >
        {{ t('play.shortAnswer.submit') }}
      </button>
      <div
        v-if="draggedLetter"
        class="combo-block-view__lifted"
        :style="{ left: `${draggedLetter.x}px`, top: `${draggedLetter.y}px` }"
        aria-hidden="true"
      >
        {{ block.letters[draggedLetter.letterIndex] }}
      </div>
      <div
        v-if="checkState?.kind === 'anagram'"
        class="combo-block-view__feedback"
        :class="checkState.correct ? 'combo-block-view__feedback--correct' : 'combo-block-view__feedback--wrong'"
      >
        <p class="combo-block-view__verdict">
          {{ t(checkState.correct ? 'play.shortAnswer.verdictCorrect' : 'play.shortAnswer.verdictWrong') }}
        </p>
        <p v-if="!checkState.correct" class="combo-block-view__right">
          {{ t('play.shortAnswer.correctAnswer', { answer: checkState.rightWord }) }}
        </p>
      </div>
    </template>

    <ComboMissingLettersBlockView
      v-else-if="block.kind === 'missingletters'"
      ref="missingLettersView"
      :block="block"
      :saved-answer="savedAnswer?.kind === 'missingletters' ? savedAnswer : null"
      :check-state="checkState?.kind === 'missingletters' ? checkState : null"
      :disabled="disabled"
      @submit="emit('submit', $event)"
    />

    <ComboRankOrderBlockView
      v-else-if="block.kind === 'rankorder'"
      ref="rankOrderView"
      :block="block"
      :saved-answer="savedAnswer?.kind === 'rankorder' ? savedAnswer : null"
      :check-state="checkState?.kind === 'rankorder' ? checkState : null"
      :disabled="disabled"
      @submit="emit('submit', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH } from '@nataskium/shared/schemas'
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import type { PlayComboAnswer, PlayComboBlock, PlayComboCheckResponse } from '@/entities/combo'
import { focusInPlace } from '@/shared'
import ComboMissingLettersBlockView from './ComboMissingLettersBlockView.vue'
import ComboRankOrderBlockView from './ComboRankOrderBlockView.vue'

const DRAG_THRESHOLD_PX = 6

type DragState = {
  letterIndex: number
  fromSlot: number | null
  x: number
  y: number
}

const props = defineProps<{
  block: PlayComboBlock
  savedAnswer: PlayComboAnswer | null
  checkState: PlayComboCheckResponse | null
  disabled: boolean
}>()

const emit = defineEmits<{
  submit: [answer: PlayComboAnswer]
}>()

const { t } = useI18n()
const heading = useTemplateRef<HTMLElement>('heading')
const missingLettersView = useTemplateRef<{ focus: () => void }>('missingLettersView')
const rankOrderView = useTemplateRef<{ focus: () => void }>('rankOrderView')

function restoreAnagramSlots(letters: readonly string[], savedWord: string | null): (number | null)[] {
  if (savedWord === null) return letters.map(() => null)
  const used = new Set<number>()
  const chars = Array.from(savedWord)
  return letters.map((_, slotIndex) => {
    const ch = chars[slotIndex]
    if (ch === undefined) return null
    const lower = ch.toLocaleLowerCase()
    const match = letters.findIndex((letter, i) => !used.has(i) && letter.toLocaleLowerCase() === lower)
    if (match === -1) return null
    used.add(match)
    return match
  })
}

const quizSelected = ref<number[]>(props.savedAnswer?.kind === 'quiz' ? [...props.savedAnswer.selected] : [])
const shortAnswerDraft = ref<string>(props.savedAnswer?.kind === 'shortanswer' ? props.savedAnswer.answer : '')
const anagramSlots = ref<(number | null)[]>(
  props.block.kind === 'anagram'
    ? restoreAnagramSlots(props.block.letters, props.savedAnswer?.kind === 'anagram' ? props.savedAnswer.word : null)
    : [],
)
const isAnagramComplete = computed(() => anagramSlots.value.length > 0 && anagramSlots.value.every((v) => v !== null))

function isAnagramSlotInPlace(slotIndex: number, letterIndex: number | null): boolean {
  if (props.block.kind !== 'anagram' || letterIndex === null) return false
  const target = props.block.targetLetters?.[slotIndex]
  if (target === undefined) return false
  return props.block.letters[letterIndex] === target
}

const slotEls = new Map<number, HTMLElement>()
const draggedLetter = ref<DragState | null>(null)
const overSlotIndex = ref<number | null>(null)
let pendingPress: { pointerId: number; letterIndex: number; fromSlot: number | null; startX: number; startY: number } | null = null
let suppressNextClick = false

function setSlotEl(slotIndex: number, el: unknown): void {
  if (el instanceof HTMLElement) slotEls.set(slotIndex, el)
  else slotEls.delete(slotIndex)
}

function findSlotAt(x: number, y: number): number | null {
  for (const [slotIndex, el] of slotEls.entries()) {
    const rect = el.getBoundingClientRect()
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return slotIndex
    }
  }
  return null
}

function startPointerPress(event: PointerEvent, letterIndex: number, fromSlot: number | null): void {
  if (props.disabled || event.button !== 0) return
  pendingPress = { pointerId: event.pointerId, letterIndex, fromSlot, startX: event.clientX, startY: event.clientY }
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerCancel)
}

function detachPointerListeners(): void {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerCancel)
}

function onWindowPointerMove(event: PointerEvent): void {
  if (!pendingPress || event.pointerId !== pendingPress.pointerId) return
  if (draggedLetter.value === null) {
    const dx = event.clientX - pendingPress.startX
    const dy = event.clientY - pendingPress.startY
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
    draggedLetter.value = {
      letterIndex: pendingPress.letterIndex,
      fromSlot: pendingPress.fromSlot,
      x: event.clientX,
      y: event.clientY,
    }
  } else {
    draggedLetter.value = { ...draggedLetter.value, x: event.clientX, y: event.clientY }
  }
  overSlotIndex.value = findSlotAt(event.clientX, event.clientY)
}

function dropDragged(drag: DragState, x: number, y: number): void {
  const targetSlot = findSlotAt(x, y)
  const next = [...anagramSlots.value]
  if (targetSlot !== null) {
    const existing = next[targetSlot] ?? null
    if (drag.fromSlot !== null) {
      next[drag.fromSlot] = existing
      next[targetSlot] = drag.letterIndex
    } else {
      next[targetSlot] = drag.letterIndex
    }
    anagramSlots.value = next
    return
  }
  if (drag.fromSlot !== null) {
    next[drag.fromSlot] = null
    anagramSlots.value = next
  }
}

function onWindowPointerUp(event: PointerEvent): void {
  if (!pendingPress || event.pointerId !== pendingPress.pointerId) return
  const drag = draggedLetter.value
  detachPointerListeners()
  pendingPress = null
  draggedLetter.value = null
  overSlotIndex.value = null
  if (drag !== null) {
    suppressNextClick = true
    dropDragged(drag, event.clientX, event.clientY)
    setTimeout(() => {
      suppressNextClick = false
    }, 0)
  }
}

function onWindowPointerCancel(): void {
  detachPointerListeners()
  pendingPress = null
  draggedLetter.value = null
  overSlotIndex.value = null
}

onBeforeUnmount(detachPointerListeners)

function onBankPointerDown(event: PointerEvent, letterIndex: number): void {
  if (anagramSlots.value.includes(letterIndex)) return
  startPointerPress(event, letterIndex, null)
}

function onSlotPointerDown(event: PointerEvent, letterIndex: number | null, slotIndex: number): void {
  if (letterIndex === null) return
  startPointerPress(event, letterIndex, slotIndex)
}

const anagramBank = useTemplateRef<HTMLElement>('anagramBank')
const anagramSubmit = useTemplateRef<HTMLButtonElement>('anagramSubmit')

// Нажатая буква отключается и теряет фокус: он переходит на следующую свободную, после последней — на «Ответить»
async function focusNextLetter(): Promise<void> {
  await nextTick()
  focusInPlace(anagramBank.value?.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? anagramSubmit.value)
}

function onBankClick(letterIndex: number): void {
  if (suppressNextClick || props.disabled || anagramSlots.value.includes(letterIndex)) return
  const emptySlot = anagramSlots.value.indexOf(null)
  if (emptySlot === -1) return
  const next = [...anagramSlots.value]
  next[emptySlot] = letterIndex
  anagramSlots.value = next
  void focusNextLetter()
}

function onSlotClick(slotIndex: number): void {
  if (suppressNextClick || props.disabled) return
  if (anagramSlots.value[slotIndex] === null) return
  const next = [...anagramSlots.value]
  next[slotIndex] = null
  anagramSlots.value = next
  void focusNextLetter()
}

function toggleQuizOption(optIndex: number): void {
  if (props.disabled || props.block.kind !== 'quiz') return
  if (props.block.selectCount === 1) {
    quizSelected.value = [optIndex]
    emit('submit', { kind: 'quiz', selected: [optIndex] })
    return
  }
  if (quizSelected.value.includes(optIndex)) {
    quizSelected.value = quizSelected.value.filter((item) => item !== optIndex)
  } else {
    quizSelected.value = [...quizSelected.value, optIndex]
  }
  if (quizSelected.value.length === props.block.selectCount) {
    emit('submit', { kind: 'quiz', selected: [...quizSelected.value] })
  }
}

type Mark = { symbol: string; label: string }

const MARK_CORRECT: Mark = { symbol: '✓', label: 'play.optionCorrect' }
const MARK_WRONG: Mark = { symbol: '✗', label: 'play.optionWrong' }
const MARK_MISSED: Mark = { symbol: '✓', label: 'play.optionMissed' }

function isQuizChosen(optIndex: number): boolean {
  if (props.savedAnswer?.kind === 'quiz') return props.savedAnswer.selected.includes(optIndex)
  return quizSelected.value.includes(optIndex)
}

function quizMark(optIndex: number): Mark | null {
  if (props.checkState?.kind !== 'quiz') return null
  const isCorrect = props.checkState.correct.includes(optIndex)
  if (isQuizChosen(optIndex)) return isCorrect ? MARK_CORRECT : MARK_WRONG
  return isCorrect ? MARK_MISSED : null
}

// aria-label заменяет содержимое кнопки, поэтому отметка после проверки добавляется в него же
function imageOptionLabel(option: { text: string }, optIndex: number): string | undefined {
  if (option.text !== '') return undefined
  const name = t('play.imageOption', { n: optIndex + 1 })
  const mark = quizMark(optIndex)
  return mark === null ? name : `${name}, ${t(mark.label)}`
}

function isTfChosen(value: boolean): boolean {
  return props.savedAnswer?.kind === 'truefalse' && props.savedAnswer.answer === value
}

function tfMark(value: boolean): Mark | null {
  if (props.checkState?.kind !== 'truefalse' || !isTfChosen(value)) return null
  return props.checkState.correct ? MARK_CORRECT : MARK_WRONG
}

function quizOptionClass(optIndex: number): Record<string, boolean> {
  const isChosen = isQuizChosen(optIndex)
  if (props.checkState?.kind !== 'quiz') {
    return { 'combo-block-view__option--selected': isChosen }
  }
  const isCorrect = props.checkState.correct.includes(optIndex)
  return {
    'combo-block-view__option--correct': isCorrect,
    'combo-block-view__option--wrong': isChosen && !isCorrect,
  }
}

function tfButtonClass(value: boolean): Record<string, boolean> {
  const isChosen = isTfChosen(value)
  if (props.checkState?.kind !== 'truefalse' || !isChosen) {
    return { 'combo-block-view__tf-button--selected': isChosen }
  }
  return {
    'combo-block-view__tf-button--correct': props.checkState.correct,
    'combo-block-view__tf-button--wrong': !props.checkState.correct,
  }
}

function submitShortAnswer(): void {
  if (props.disabled) return
  const trimmed = shortAnswerDraft.value.trim()
  if (trimmed === '') return
  emit('submit', { kind: 'shortanswer', answer: trimmed })
}

function submitAnagram(): void {
  if (props.disabled || props.block.kind !== 'anagram' || !isAnagramComplete.value) return
  const word = anagramSlots.value
    .map((idx) => (idx !== null && props.block.kind === 'anagram' ? (props.block.letters[idx] ?? '') : ''))
    .join('')
  emit('submit', { kind: 'anagram', word })
}

defineExpose({
  focus: () => {
    if (props.block.kind === 'missingletters') missingLettersView.value?.focus()
    else if (props.block.kind === 'rankorder') rankOrderView.value?.focus()
    else focusInPlace(heading.value)
  },
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.combo-block-view {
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

.combo-block-view__card {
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
    min-height: 160px;
    padding: 28px 32px;
  }

  @include desktop {
    min-height: 200px;
    padding: 36px 44px;
  }
}

.combo-block-view__image {
  display: block;
  max-width: 100%;
  max-height: 220px;
  border-radius: var(--radius-m);
  object-fit: contain;

  @include tablet {
    max-height: 300px;
  }
}

.combo-block-view__text {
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
    font-size: var(--text-4xl);
  }
}

.combo-block-view__hint {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  text-align: center;
}

.combo-block-view__options {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;

  @include tablet {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}

.combo-block-view__option {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 54px;
  padding: 12px 32px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  overflow: hidden;
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  overflow-wrap: anywhere;
  @include hyphenate-long-words(10, 3);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(115deg, transparent 25%, rgb(var(--rgb-white) / 0.22) 50%, transparent 75%);
    transform: translateX(-130%);
    pointer-events: none;
  }

  @media (hover: hover) {
    &:hover:not(:disabled, .combo-block-view__option--selected) {
      border-color: var(--g-accent);
      background: var(--g-surface-hover);
      box-shadow: 0 8px 20px rgb(var(--rgb-night) / 0.2);
      transform: translateY(-3px);

      &::before {
        transform: translateX(130%);
        transition: transform 0.55s ease;
      }
    }
  }

  &--selected {
    border-color: var(--g-accent);
    background: var(--g-accent-soft);
    box-shadow:
      inset 0 0 0 3px var(--g-accent),
      0 0 0 3px var(--g-accent-ring);
    animation: combo-option-pop 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  &--correct {
    border-color: var(--g-ok);
    background: var(--g-ok-soft);
  }

  &--wrong {
    border-color: var(--g-bad);
    background: var(--g-bad-soft);
  }

  &:disabled {
    cursor: default;
  }
}

.combo-block-view__mark {
  position: absolute;
  top: 6px;
  inset-inline-end: 6px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--g-ok);
  color: var(--g-on-ok);
  font-size: var(--text-s);
  font-weight: 800;
  line-height: 1;

  .combo-block-view__option--wrong &,
  .combo-block-view__tf-button--wrong & {
    background: var(--g-bad);
    color: var(--g-on-bad);
  }
}

.combo-block-view__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.combo-block-view__option-image {
  max-width: 100%;
  max-height: 120px;
  border-radius: var(--radius-s);
  object-fit: contain;
}

.combo-block-view__tf-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.combo-block-view__tf-button {
  position: relative;
  min-height: 60px;
  padding: 14px 16px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  overflow: hidden;
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(115deg, transparent 25%, rgb(var(--rgb-white) / 0.22) 50%, transparent 75%);
    transform: translateX(-130%);
    pointer-events: none;
  }

  @media (hover: hover) {
    &:hover:not(:disabled, .combo-block-view__tf-button--selected) {
      border-color: var(--g-accent);
      background: var(--g-surface-hover);
      box-shadow: 0 8px 20px rgb(var(--rgb-night) / 0.2);
      transform: translateY(-3px);

      &::before {
        transform: translateX(130%);
        transition: transform 0.55s ease;
      }
    }
  }

  &--selected {
    border-color: var(--g-accent);
    background: var(--g-accent-soft);
    box-shadow:
      inset 0 0 0 3px var(--g-accent),
      0 0 0 3px var(--g-accent-ring);
    animation: combo-option-pop 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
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

.combo-block-view__sa-form {
  display: flex;
  flex-direction: column;
  gap: 10px;

  @include tablet {
    flex-direction: row;
    gap: 12px;
  }
}

.combo-block-view__input {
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
    font-size: var(--text-l);
  }
}

.combo-block-view__submit {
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
    align-self: center;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.combo-block-view__anagram-slots,
.combo-block-view__anagram-bank {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.combo-block-view__tile {
  display: grid;
  place-items: center;
  min-width: 44px;
  height: 48px;
  padding: 0 10px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-s);
  background: var(--g-surface);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  cursor: grab;
  user-select: none;
  touch-action: none;

  &--placed {
    border-color: var(--g-accent);
  }

  &--in-place {
    border-style: solid;
    border-color: var(--g-ok);
    box-shadow: 0 0 0 2px var(--g-ok);
  }

  &--ok {
    border-color: var(--g-ok);
    background: var(--g-ok-soft);
  }

  &--wrong {
    border-color: var(--g-bad);
    background: var(--g-bad-soft);
  }

  &--empty {
    border-style: dashed;
    background: transparent;
    cursor: default;
  }

  &--over {
    border-style: solid;
    border-color: var(--color-orange);
    background: rgb(var(--rgb-orange) / 0.18);
  }

  &--ghost {
    opacity: 0.15;
  }

  &--used {
    border-style: dashed;
    background: transparent;
    opacity: 0.14;
    cursor: default;
  }

  &:disabled:not(&--used):not(&--empty):not(&--placed) {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.combo-block-view__lifted {
  position: fixed;
  z-index: var(--z-drag-chip);
  display: grid;
  place-items: center;
  min-width: 48px;
  height: 52px;
  padding: 0 12px;
  border: 2px solid var(--color-orange);
  border-radius: var(--radius-s);
  background: var(--g-hand);
  color: var(--color-white);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  pointer-events: none;
  transform: translate(-50%, -50%) scale(1.08);
  box-shadow: 0 8px 20px rgb(0 0 0 / 0.25);
}

.combo-block-view__feedback {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--radius-m);
  text-align: center;

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 2px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 2px var(--g-bad);
  }
}

.combo-block-view__verdict {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 700;
}

.combo-block-view__right {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 600;
}

@keyframes combo-option-pop {
  0% {
    transform: scale(1);
  }

  45% {
    transform: scale(1.03);
  }

  100% {
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .combo-block-view__option,
  .combo-block-view__tf-button {
    transition: none;

    &::before {
      display: none;
    }

    &:hover:not(:disabled) {
      transform: none;
    }

    &--selected {
      animation: none;
    }
  }
}
</style>
