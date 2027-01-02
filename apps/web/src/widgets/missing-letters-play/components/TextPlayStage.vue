<template>
  <form class="text-play-stage" novalidate @submit.prevent="onSubmit">
    <p class="text-play-stage__progress">
      {{ t('missingLettersPlay.textProgress', { filled: filledCount, total: totalGaps }) }}
    </p>

    <div
      v-if="answerMode === 'choices' && canAnswer && activeChoices.length > 0"
      ref="dock"
      class="text-play-stage__dock"
      role="group"
      :aria-label="t('missingLettersPlay.choicesAria', { n: activeGap + 1 })"
    >
      <div class="text-play-stage__dock-head">
        <button
          type="button"
          class="text-play-stage__nav"
          :disabled="activeGap <= 0"
          :aria-label="t('missingLettersPlay.prevGap')"
          @click="activeGap -= 1"
        >
          ‹
        </button>
        <span class="text-play-stage__dock-label">
          {{ t('missingLettersPlay.activeGapLabel', { current: activeGap + 1, total: totalGaps }) }}
        </span>
        <button
          type="button"
          class="text-play-stage__nav"
          :disabled="activeGap >= totalGaps - 1"
          :aria-label="t('missingLettersPlay.nextGap')"
          @click="activeGap += 1"
        >
          ›
        </button>
      </div>

      <div ref="choiceList" class="text-play-stage__choices">
        <button
          v-for="option in activeChoices"
          :key="option"
          type="button"
          class="text-play-stage__choice"
          :class="{ 'text-play-stage__choice--selected': answers[activeGap] === option }"
          :aria-pressed="answers[activeGap] === option"
          @click="chooseOption(option)"
        >
          {{ option }}
        </button>
      </div>
    </div>

    <div class="text-play-stage__passage">
      <p v-for="(line, lineIndex) in parsedLines" :key="lineIndex" class="text-play-stage__line">
        <template v-for="(token, tokenIndex) in line" :key="tokenIndex">
          <span v-if="token.kind === 'space'" class="text-play-stage__space">{{ token.text }}</span>
          <span v-else class="text-play-stage__word">
            <template v-for="(part, partIndex) in token.parts" :key="partIndex">
              <template v-if="part.kind === 'text'">{{ part.text }}</template>

              <input
                v-else-if="answerMode === 'keyboard'"
                :ref="(el) => setInputRef(part.gapIndex, el)"
                :value="answers[part.gapIndex] ?? ''"
                class="text-play-stage__input"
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
                @input="emit('updateAnswer', part.gapIndex, ($event.target as HTMLInputElement).value)"
                @keydown.enter.prevent="onKeyboardEnter(part.gapIndex)"
              >

              <button
                v-else
                ref="slots"
                type="button"
                class="text-play-stage__slot"
                :class="{
                  'text-play-stage__slot--active': activeGap === part.gapIndex && canAnswer,
                  'text-play-stage__slot--filled': Boolean(answers[part.gapIndex]),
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
        </template>
      </p>
    </div>

    <div class="text-play-stage__actions">
      <button
        type="submit"
        class="text-play-stage__submit"
        :disabled="!isAllFilled || !canAnswer || busy"
      >
        {{ t('missingLettersPlay.check') }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import {
  MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH,
  type MissingLettersAnswerMode,
} from '@nataskium/shared/schemas'
import { computed, inject, nextTick, ref, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import { PLAYER_SCROLL_KEY } from '@/features/play-session'
import { focusInPlace } from '@/shared'

type WordPart = { kind: 'text'; text: string } | { kind: 'gap'; gapIndex: number }
type LineToken = { kind: 'space'; text: string } | { kind: 'word'; parts: WordPart[] }

const props = defineProps<{
  segments: readonly string[]
  choices: readonly (readonly string[])[] | null
  answerMode: MissingLettersAnswerMode
  answers: readonly string[]
  filledCount: number
  totalGaps: number
  canAnswer: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  updateAnswer: [gapIndex: number, value: string]
  selectOption: []
  submit: []
}>()

const DOCK_GAP_PX = 8

const { t } = useI18n()
const scrollContainer = inject(PLAYER_SCROLL_KEY, null)
const dock = useTemplateRef<HTMLElement>('dock')
const choiceList = useTemplateRef<HTMLElement>('choiceList')
const activeGap = ref(0)
const slotButtons = useTemplateRef<HTMLButtonElement[]>('slots')
const inputRefs = ref<(HTMLInputElement | null)[]>([])

const isAllFilled = computed(() => props.totalGaps > 0 && props.filledCount === props.totalGaps)
const activeChoices = computed(() => props.choices?.[activeGap.value] ?? [])

const parsedLines = computed<LineToken[][]>(() => {
  const lines: LineToken[][] = [[]]
  let currentWord: WordPart[] = []

  const flushWord = (): void => {
    if (currentWord.length > 0) {
      lines[lines.length - 1]!.push({ kind: 'word', parts: currentWord })
      currentWord = []
    }
  }

  props.segments.forEach((segment, index) => {
    const rawLines = segment.split('\n')
    rawLines.forEach((linePart, linePos) => {
      if (linePos > 0) {
        flushWord()
        lines.push([])
      }
      const chunks = linePart.split(/(\s+)/)
      for (const chunk of chunks) {
        if (chunk.length === 0) continue
        if (/^\s+$/.test(chunk)) {
          flushWord()
          lines[lines.length - 1]!.push({ kind: 'space', text: chunk })
        } else {
          currentWord.push({ kind: 'text', text: chunk })
        }
      }
    })

    if (index < props.segments.length - 1) {
      currentWord.push({ kind: 'gap', gapIndex: index })
    }
  })

  flushWord()
  return lines
})

function setInputRef(index: number, el: Element | ComponentPublicInstance | null): void {
  inputRefs.value[index] = el instanceof HTMLInputElement ? el : null
}

function inputWidth(value: string): string {
  const len = Math.max(2, [...value].length + 1)
  return `${Math.min(len * 0.9 + 1.1, 7.5)}ch`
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

function chooseOption(option: string): void {
  const currentGap = activeGap.value
  emit('selectOption')
  emit('updateAnswer', currentGap, option)
  const nextEmpty = props.answers.findIndex(
    (val, idx) => idx > currentGap && val.trim().length === 0,
  )
  if (nextEmpty !== -1) {
    void moveToGap(nextEmpty)
    return
  }
  const firstEmpty = props.answers.findIndex(
    (val, idx) => idx !== currentGap && val.trim().length === 0,
  )
  if (firstEmpty !== -1) void moveToGap(firstEmpty)
}

// Нажатая буква исчезает вместе с фокусом: он переходит на варианты следующего пропуска, они стоят в разметке перед текстом
async function moveToGap(index: number): Promise<void> {
  activeGap.value = index
  await nextTick()
  choiceList.value?.querySelector('button')?.focus({ preventScroll: true })
}

// Активный пропуск не прячется за краем экрана и под закреплёнными вариантами: их высота зависит от числа рядов.
// flush: 'post' — чтобы измерить уже обновлённые варианты
watch(activeGap, (index) => {
  const slot = slotButtons.value?.[index]
  if (!slot || !dock.value) return
  const scroller = scrollContainer?.value
  const styles = scroller ? getComputedStyle(scroller) : null
  // scroll-padding-top браузер добавит сам
  const stickyTop = (parseFloat(styles?.paddingTop ?? '') || 0) - (parseFloat(styles?.scrollPaddingTop ?? '') || 0)
  slot.style.scrollMarginTop = `${stickyTop + dock.value.offsetHeight + DOCK_GAP_PX}px`
  slot.scrollIntoView?.({ block: 'nearest' })
}, { flush: 'post' })

function onSubmit(): void {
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

.text-play-stage {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.text-play-stage__progress {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 600;
  text-align: center;

  @include tablet {
    font-size: var(--text-m);
  }

  @include desktop {
    font-size: var(--text-l);
  }
}

.text-play-stage__passage {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 18px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  font-size: var(--text-xl);
  font-weight: 500;
  line-height: 2.1;
  color: var(--g-text);

  @include tablet {
    gap: 14px;
    padding: 26px 28px;
    font-size: var(--text-2xl);
    line-height: 2.15;
  }

  @include desktop {
    gap: 16px;
    padding: 32px 38px;
    font-size: var(--text-3xl);
    line-height: 2.2;
  }

  :fullscreen & {
    @include desktop {
      padding: 38px 46px;
      font-size: var(--text-4xl);
    }
  }
}

.text-play-stage__line {
  margin: 0;
}

.text-play-stage__space {
  white-space: pre-wrap;
}

.text-play-stage__word {
  display: inline-block;
  max-width: 100%;
  word-break: break-all;
}

.text-play-stage__input {
  display: inline-block;
  min-width: 40px;
  height: 36px;
  margin-inline: 2px;
  padding: 2px 6px;
  border: 2px solid var(--g-accent);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-night);
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  text-align: center;
  vertical-align: baseline;

  @include tablet {
    min-width: 46px;
    height: 42px;
    font-size: var(--text-xl);
  }

  @include desktop {
    min-width: 54px;
    height: 48px;
    margin-inline: 4px;
    font-size: var(--text-2xl);
  }

  &:focus {
    outline: 3px solid var(--g-focus);
    outline-offset: 1px;
  }

  &:disabled {
    opacity: 0.65;
  }
}

.text-play-stage__slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  min-height: 34px;
  margin-inline: 2px;
  padding: 2px 8px;
  border: 2px dashed var(--g-accent);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--g-accent);
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1;
  vertical-align: baseline;
  cursor: pointer;
  scroll-margin-bottom: 48px;

  @include tablet {
    min-width: 40px;
    min-height: 40px;
    padding: 3px 10px;
    font-size: var(--text-xl);
  }

  @include desktop {
    min-width: 48px;
    min-height: 46px;
    margin-inline: 4px;
    padding: 4px 12px;
    font-size: var(--text-2xl);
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
  }}

.text-play-stage__dock {
  position: sticky;
  top: var(--play-sticky-top, var(--header-height));
  z-index: var(--z-fill-blanks-tray);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--g-line);
  border-radius: var(--radius-l);
  background: var(--g-sticky);
  box-shadow: 0 10px 24px rgb(0 0 0 / 0.3);

  @include phone-landscape {
    flex-flow: row wrap;
    justify-content: center;
    padding: 8px 12px;
  }
}

.text-play-stage__dock-head {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.text-play-stage__dock-label {
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 600;

  @include desktop {
    font-size: var(--text-l);
  }
}

.text-play-stage__nav {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0 0 2px;
  border: 1px solid var(--g-line);
  border-radius: 50%;
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-xl);
  font-weight: 700;
  cursor: pointer;

  @include desktop {
    width: 42px;
    height: 42px;
    font-size: var(--text-2xl);
  }

  // Зона нажатия 44px: 36px с рамкой 1px
  &::before {
    content: '';
    position: absolute;
    inset: -5px;
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.text-play-stage__choices {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;

  @include desktop {
    gap: 14px;
  }
}

.text-play-stage__choice {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 68px;
  min-height: 48px;
  padding: 8px 16px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  cursor: pointer;

  @include tablet {
    min-width: 80px;
    min-height: 54px;
    padding: 10px 22px;
    font-size: var(--text-2xl);
  }

  @include desktop {
    min-width: 92px;
    min-height: 60px;
    padding: 12px 26px;
    font-size: var(--text-3xl);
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

.text-play-stage__actions {
  display: flex;
  justify-content: center;
}

.text-play-stage__submit {
  @include play-action;
  max-width: 320px;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}
</style>
