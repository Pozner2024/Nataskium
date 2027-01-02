<template>
  <div class="combo-ml-play">
    <div class="combo-ml-play__card">
      <img v-if="block.imageUrl" class="combo-ml-play__image" :src="block.imageUrl" alt="">
      <p ref="heading" class="combo-ml-play__hint" tabindex="-1">
        {{ block.hint || t('gameTypes.missingletters.name') }}
      </p>

      <div class="combo-ml-play__word">
        <template v-for="(segment, segIdx) in block.segments" :key="segIdx">
          <span v-if="segment" class="combo-ml-play__segment">{{ segment }}</span>
          <template v-if="segIdx < gapCount">
            <input
              v-if="block.answerMode === 'keyboard'"
              :ref="(el) => setInputEl(segIdx, el)"
              v-model="drafts[segIdx]"
              class="combo-ml-play__input"
              :class="gapClass(segIdx)"
              type="text"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              :maxlength="MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH"
              :aria-label="t('missingLettersPlay.gapAria', { n: segIdx + 1 })"
              :disabled="disabled"
              @keydown.enter.prevent="onGapEnter(segIdx)"
            >
            <button
              v-else
              class="combo-ml-play__slot"
              :class="[gapClass(segIdx), { 'combo-ml-play__slot--active': activeGap === segIdx && !disabled }]"
              type="button"
              :aria-label="t('missingLettersPlay.gapValueAria', { n: segIdx + 1, value: drafts[segIdx] || t('missingLettersPlay.gapEmpty') })"
              :aria-pressed="activeGap === segIdx"
              :disabled="disabled"
              @click="activeGap = segIdx"
            >
              {{ drafts[segIdx] || '…' }}
            </button>
          </template>
        </template>
      </div>
    </div>

    <div
      v-if="block.answerMode === 'choices' && activeOptions.length > 0 && !checkState"
      class="combo-ml-play__choices"
      role="group"
      :aria-label="t('missingLettersPlay.choicesAria', { n: activeGap + 1 })"
    >
      <button
        v-for="(option, optIdx) in activeOptions"
        :key="optIdx"
        class="combo-ml-play__choice"
        :class="{ 'combo-ml-play__choice--selected': drafts[activeGap] === option }"
        type="button"
        :aria-pressed="drafts[activeGap] === option"
        :disabled="disabled"
        @click="pickChoice(option)"
      >
        {{ option }}
      </button>
    </div>

    <button
      class="combo-ml-play__submit"
      type="button"
      :disabled="disabled || !isComplete"
      @click="submit"
    >
      {{ t('play.shortAnswer.submit') }}
    </button>

    <div
      v-if="checkState"
      class="combo-ml-play__feedback"
      :class="allCorrect ? 'combo-ml-play__feedback--correct' : 'combo-ml-play__feedback--wrong'"
    >
      <p class="combo-ml-play__verdict">
        {{ t(allCorrect ? 'play.shortAnswer.verdictCorrect' : 'play.shortAnswer.verdictWrong') }}
      </p>
      <p v-if="!allCorrect" class="combo-ml-play__right">
        {{ t('play.shortAnswer.correctAnswer', { answer: assembledRightWord }) }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH } from '@nataskium/shared/schemas'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import type { PlayComboAnswer, PlayComboBlock, PlayComboCheckResponse } from '@/entities/combo'
import { focusInPlace } from '@/shared'

type MissingLettersBlock = Extract<PlayComboBlock, { kind: 'missingletters' }>
type MissingLettersAnswer = Extract<PlayComboAnswer, { kind: 'missingletters' }>
type MissingLettersCheck = Extract<PlayComboCheckResponse, { kind: 'missingletters' }>

const props = defineProps<{
  block: MissingLettersBlock
  savedAnswer: MissingLettersAnswer | null
  checkState: MissingLettersCheck | null
  disabled: boolean
}>()

const emit = defineEmits<{
  submit: [answer: MissingLettersAnswer]
}>()

const { t } = useI18n()
const heading = useTemplateRef<HTMLElement>('heading')
const gapCount = computed(() => Math.max(0, props.block.segments.length - 1))

const drafts = ref<string[]>(
  Array.from({ length: gapCount.value }, (_, index) => props.savedAnswer?.answers[index] ?? ''),
)
const activeGap = ref(0)
const inputEls = new Map<number, HTMLInputElement>()

function setInputEl(index: number, el: unknown): void {
  if (el instanceof HTMLInputElement) inputEls.set(index, el)
  else inputEls.delete(index)
}

function onGapEnter(currentIdx: number): void {
  if (isComplete.value) {
    submit()
    return
  }
  const nextEmpty = drafts.value.findIndex((value, idx) => idx > currentIdx && value.trim() === '')
  const fallbackEmpty = drafts.value.findIndex((value) => value.trim() === '')
  const target = nextEmpty !== -1 ? nextEmpty : fallbackEmpty
  if (target !== -1) inputEls.get(target)?.focus()
}

const activeOptions = computed(() => props.block.choices?.[activeGap.value] ?? [])
const isComplete = computed(() => gapCount.value > 0 && drafts.value.every((value) => value.trim() !== ''))
const allCorrect = computed(() => props.checkState !== null && props.checkState.results.every(Boolean))

const assembledRightWord = computed(() => {
  if (!props.checkState) return ''
  let out = ''
  for (let i = 0; i < props.block.segments.length; i++) {
    out += props.block.segments[i] ?? ''
    if (i < props.checkState.correctAnswers.length) {
      out += props.checkState.correctAnswers[i] ?? ''
    }
  }
  return out
})

function gapClass(index: number): Record<string, boolean> {
  if (!props.checkState) return {}
  const ok = props.checkState.results[index] === true
  return {
    'combo-ml-play__gap--correct': ok,
    'combo-ml-play__gap--wrong': !ok,
  }
}

function pickChoice(option: string): void {
  if (props.disabled) return
  drafts.value[activeGap.value] = option
  const nextEmpty = drafts.value.findIndex((value, idx) => idx > activeGap.value && value.trim() === '')
  if (nextEmpty !== -1) {
    activeGap.value = nextEmpty
    return
  }
  const firstEmpty = drafts.value.findIndex((value) => value.trim() === '')
  if (firstEmpty !== -1) activeGap.value = firstEmpty
}

function submit(): void {
  if (props.disabled || !isComplete.value) return
  emit('submit', {
    kind: 'missingletters',
    answers: drafts.value.map((value) => value.trim()),
  })
}

defineExpose({ focus: () => focusInPlace(heading.value) })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.combo-ml-play {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.combo-ml-play__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 20px 16px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  text-align: center;
}

.combo-ml-play__image {
  max-width: 100%;
  max-height: 180px;
  border-radius: var(--radius-s);
  object-fit: contain;
}

.combo-ml-play__hint {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.combo-ml-play__word {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.4;
}

.combo-ml-play__segment {
  max-width: 100%;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.combo-ml-play__input,
.combo-ml-play__slot {
  min-width: 52px;
  max-width: 96px;
  height: 44px;
  padding: 0 8px;
  border: 2px solid var(--g-accent);
  border-radius: var(--radius-s);
  font: inherit;
  font-size: var(--text-xl);
  font-weight: 700;
  text-align: center;
}

.combo-ml-play__input {
  background: var(--color-white);
  color: var(--color-night);
}

.combo-ml-play__slot {
  background: var(--g-surface);
  color: var(--g-text);
  cursor: pointer;

  &--active {
    box-shadow: 0 0 0 3px rgb(var(--rgb-orange) / 0.3);
  }
}

.combo-ml-play__gap--correct {
  border-color: var(--g-ok);
  background: var(--g-ok-soft);
  color: var(--g-text);
}

.combo-ml-play__gap--wrong {
  border-color: var(--g-bad);
  background: var(--g-bad-soft);
  color: var(--g-text);
}

.combo-ml-play__choices {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.combo-ml-play__choice {
  min-width: 56px;
  min-height: 48px;
  padding: 8px 16px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  cursor: pointer;

  &--selected {
    border-color: var(--g-accent);
    background: rgb(var(--rgb-orange) / 0.18);
  }
}

.combo-ml-play__submit {
  @include play-action;
  width: 100%;
}

.combo-ml-play__feedback {
  padding: 12px 16px;
  border-radius: var(--radius-m);
  text-align: center;

  &--correct {
    background: var(--g-ok-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-ok);
  }

  &--wrong {
    background: var(--g-bad-soft);
    box-shadow: inset 0 0 0 1.5px var(--g-bad);
  }
}

.combo-ml-play__verdict,
.combo-ml-play__right {
  margin: 0;
  font-size: var(--text-m);
  line-height: 1.4;
}

.combo-ml-play__verdict {
  font-weight: 700;
}

.combo-ml-play__right {
  margin-top: 4px;
}
</style>
