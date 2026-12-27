<template>
  <div v-if="block" class="combo-ml-editor">
    <label class="combo-ml-editor__label" :for="`combo-ml-word-${index}`">
      {{ t('teacher.missingLettersEditor.wordFieldLabel') }}
    </label>
    <input
      :id="`combo-ml-word-${index}`"
      :value="block.item.word"
      class="combo-ml-editor__input"
      type="text"
      :maxlength="MISSING_LETTERS_WORD_MAX_LENGTH"
      :placeholder="t('teacher.missingLettersEditor.wordPlaceholder')"
      :disabled="disabled"
      :aria-invalid="fieldError(`blocks.${index}.item.word`) !== undefined"
      :aria-describedby="fieldError(`blocks.${index}.item.word`) ? comboErrorId(`blocks.${index}.item.word`) : undefined"
      @input="onWordInput"
    >
    <p v-if="fieldError(`blocks.${index}.item.word`)" :id="comboErrorId(`blocks.${index}.item.word`)" class="combo-ml-editor__error" role="alert">
      {{ fieldError(`blocks.${index}.item.word`) }}
    </p>

    <div v-if="letterCells.length > 0" class="combo-ml-editor__picker">
      <div class="combo-ml-editor__picker-head">
        <span class="combo-ml-editor__label">{{ t('teacher.missingLettersEditor.tapLettersHint') }}</span>
        <button
          v-if="block.item.gaps.length > 0"
          class="combo-ml-editor__clear"
          type="button"
          :disabled="disabled"
          @click="store.setMissingLettersGaps(index, [])"
        >
          {{ t('teacher.missingLettersEditor.clearGaps') }}
        </button>
      </div>

      <div class="combo-ml-editor__tiles" role="group" :aria-label="t('teacher.missingLettersEditor.tapLettersHint')">
        <template v-for="cell in letterCells" :key="cell.index">
          <button
            v-if="cell.isLetter"
            type="button"
            class="combo-ml-editor__tile"
            :class="{ 'combo-ml-editor__tile--hidden': hiddenSet.has(cell.index) }"
            :aria-pressed="hiddenSet.has(cell.index)"
            :aria-label="
              hiddenSet.has(cell.index)
                ? t('teacher.missingLettersEditor.tileHiddenAria', { letter: cell.char })
                : t('teacher.missingLettersEditor.tileVisibleAria', { letter: cell.char })
            "
            :disabled="disabled"
            @click="toggleLetter(cell.index)"
          >
            {{ cell.char }}
          </button>
          <span v-else class="combo-ml-editor__sep">{{ cell.char }}</span>
        </template>
      </div>

      <p v-if="block.item.gaps.length > 0" class="combo-ml-editor__preview">
        <span class="combo-ml-editor__preview-label">{{ t('teacher.missingLettersEditor.studentPreview') }}</span>
        <span class="combo-ml-editor__preview-word">
          <template v-for="(segment, segIdx) in previewSegments" :key="segIdx">
            <template v-if="segment">{{ segment }}</template>
            <span v-if="segIdx < previewSegments.length - 1" class="combo-ml-editor__blank" aria-hidden="true" />
          </template>
        </span>
      </p>

      <p v-if="notice" class="combo-ml-editor__notice" role="status">{{ notice }}</p>
    </div>

    <p v-if="gapsError" class="combo-ml-editor__error" role="alert">{{ gapsError }}</p>

    <div class="combo-ml-editor__mode" role="radiogroup" :aria-label="t('teacher.missingLettersSettings.answerModeLabel')">
      <span class="combo-ml-editor__label">{{ t('teacher.missingLettersSettings.answerModeLabel') }}</span>
      <div class="combo-ml-editor__mode-options">
        <label class="combo-ml-editor__mode-option">
          <input
            type="radio"
            :name="`combo-ml-mode-${index}`"
            :checked="block.answerMode === 'keyboard'"
            :disabled="disabled"
            @change="store.setMissingLettersAnswerMode(index, 'keyboard')"
          >
          <span>{{ t('teacher.missingLettersSettings.answerModes.keyboard') }}</span>
        </label>
        <label class="combo-ml-editor__mode-option">
          <input
            type="radio"
            :name="`combo-ml-mode-${index}`"
            :checked="block.answerMode === 'choices'"
            :disabled="disabled"
            @change="store.setMissingLettersAnswerMode(index, 'choices')"
          >
          <span>{{ t('teacher.missingLettersSettings.answerModes.choices') }}</span>
        </label>
      </div>
    </div>

    <div v-if="block.answerMode === 'choices' && block.item.gaps.length > 0" class="combo-ml-editor__choices">
      <p class="combo-ml-editor__label">{{ t('teacher.missingLettersEditor.choicesTitle') }}</p>
      <div v-for="(gap, gapIdx) in block.item.gaps" :key="`${gap.start}-${gap.end}`" class="combo-ml-editor__gap-row">
        <span class="combo-ml-editor__gap-answer">{{ expectedAnswers[gapIdx] }}</span>
        <div class="combo-ml-editor__distractors">
          <div v-for="(distractor, dIdx) in gap.distractors" :key="dIdx" class="combo-ml-editor__distractor-wrap">
            <input
              :value="distractor"
              class="combo-ml-editor__distractor-input"
              type="text"
              :maxlength="MAX_MISSING_LETTERS_OPTION_LENGTH"
              :placeholder="t('teacher.missingLettersEditor.distractorPlaceholder')"
              :aria-label="t('teacher.missingLettersEditor.distractorAria', { n: dIdx + 1 })"
              :disabled="disabled"
              :aria-invalid="fieldError(`blocks.${index}.item.gaps.${gapIdx}.distractors.${dIdx}`) !== undefined"
              :aria-describedby="gapError(gapIdx) ? comboErrorId(`blocks.${index}.item.gaps.${gapIdx}`) : undefined"
              @input="store.setMissingLettersDistractor(index, gapIdx, dIdx, ($event.target as HTMLInputElement).value)"
            >
            <button
              v-if="gap.distractors.length > 1"
              class="combo-ml-editor__icon-remove"
              type="button"
              :disabled="disabled"
              :aria-label="t('teacher.missingLettersEditor.removeDistractor')"
              @click="store.removeMissingLettersDistractor(index, gapIdx, dIdx)"
            >
              ×
            </button>
          </div>
          <button
            v-if="gap.distractors.length < MAX_MISSING_LETTERS_DISTRACTORS"
            class="combo-ml-editor__add-distractor"
            type="button"
            :disabled="disabled"
            @click="store.addMissingLettersDistractor(index, gapIdx)"
          >
            + {{ t('teacher.missingLettersEditor.addDistractor') }}
          </button>
        </div>
        <p v-if="gapError(gapIdx)" :id="comboErrorId(`blocks.${index}.item.gaps.${gapIdx}`)" class="combo-ml-editor__error" role="alert">{{ gapError(gapIdx) }}</p>
      </div>
    </div>

    <label class="combo-ml-editor__label" :for="`combo-ml-hint-${index}`">
      {{ t('teacher.missingLettersEditor.hintFieldLabel') }}
    </label>
    <input
      :id="`combo-ml-hint-${index}`"
      v-model="block.item.hint"
      class="combo-ml-editor__input"
      type="text"
      :maxlength="MISSING_LETTERS_HINT_MAX_LENGTH"
      :placeholder="t('teacher.missingLettersEditor.hintPlaceholder')"
      :disabled="disabled"
      :aria-invalid="fieldError(`blocks.${index}.item.hint`) !== undefined"
      :aria-describedby="fieldError(`blocks.${index}.item.hint`) ? comboErrorId(`blocks.${index}.item.hint`) : undefined"
    >
    <p v-if="fieldError(`blocks.${index}.item.hint`)" :id="comboErrorId(`blocks.${index}.item.hint`)" class="combo-ml-editor__error" role="alert">
      {{ fieldError(`blocks.${index}.item.hint`) }}
    </p>

    <ImageField
      variant="question"
      :image-url="store.imageUrlOf(block.item.imageId)"
      :source-file="store.imageSourceOf(block.item.imageId)"
      :label="t('teacher.comboEditor.blockImageLabel', { n: index + 1 })"
      :disabled="disabled"
      :upload="uploadImage"
      @change="(img, src) => store.setBlockImage(index, img, src)"
    />
    <p v-if="fieldError(`blocks.${index}.item.imageId`)" :id="comboErrorId(`blocks.${index}.item.imageId`)" class="combo-ml-editor__error" role="alert">
      {{ fieldError(`blocks.${index}.item.imageId`) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import {
  expandGapsToLetterIndices,
  extractGapAnswers,
  isLetterChar,
  mergeLetterIndicesToGaps,
  splitByGaps,
  toCodePoints,
} from '@nataskium/shared/missing-letters'
import {
  MAX_MISSING_LETTERS_DISTRACTORS,
  MAX_MISSING_LETTERS_GAP_LENGTH,
  MAX_MISSING_LETTERS_GAPS_PER_WORD,
  MAX_MISSING_LETTERS_OPTION_LENGTH,
  MISSING_LETTERS_HINT_MAX_LENGTH,
  MISSING_LETTERS_WORD_MAX_LENGTH,
  type ComboBlock,
} from '@nataskium/shared/schemas'
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import type { UploadedImage } from '@/entities/quiz'
import { ImageField } from '@/features/image-field'
import { comboErrorId } from '../comboErrors'
import { useComboEditorStore } from '../store'

type MissingLettersBlock = Extract<ComboBlock, { kind: 'missingletters' }>

const props = defineProps<{
  index: number
  disabled: boolean
  fieldError: (path: string) => string | undefined
  uploadImage: (file: File) => Promise<UploadedImage>
}>()

const { t } = useI18n()
const store = useComboEditorStore()
const notice = ref('')
const block = computed<MissingLettersBlock | null>(() => {
  const candidate = store.activity.blocks[props.index]
  return candidate?.kind === 'missingletters' ? candidate : null
})

const letterCells = computed(() =>
  toCodePoints(block.value?.item.word ?? '').map((char, idx) => ({
    index: idx,
    char,
    isLetter: isLetterChar(char),
  })),
)
const hiddenSet = computed(() => new Set(expandGapsToLetterIndices(block.value?.item.gaps ?? [])))
const previewSegments = computed(() => splitByGaps(block.value?.item.word ?? '', block.value?.item.gaps ?? []))
const expectedAnswers = computed(() => extractGapAnswers(block.value?.item.word ?? '', block.value?.item.gaps ?? []))

const gapsError = computed(() => {
  const direct = props.fieldError(`blocks.${props.index}.item.gaps`)
  if (direct) return direct
  const count = block.value?.item.gaps.length ?? 0
  for (let i = 0; i < count; i++) {
    const err = props.fieldError(`blocks.${props.index}.item.gaps.${i}`)
    if (err) return err
  }
  return undefined
})

function gapError(gapIdx: number): string | undefined {
  const direct = props.fieldError(`blocks.${props.index}.item.gaps.${gapIdx}.distractors`)
  if (direct) return direct
  const distractors = block.value?.item.gaps[gapIdx]?.distractors ?? []
  for (let d = 0; d < distractors.length; d++) {
    const err = props.fieldError(`blocks.${props.index}.item.gaps.${gapIdx}.distractors.${d}`)
    if (err) return err
  }
  return undefined
}

function onWordInput(event: Event): void {
  notice.value = ''
  store.setMissingLettersWord(props.index, (event.target as HTMLInputElement).value)
}

function toggleLetter(letterIndex: number): void {
  if (!block.value) return
  notice.value = ''
  const nextIndices = new Set(hiddenSet.value)
  if (nextIndices.has(letterIndex)) {
    nextIndices.delete(letterIndex)
  } else {
    nextIndices.add(letterIndex)
  }

  // В каждом слове должна остаться хотя бы одна видимая буква
  const chars = toCodePoints(block.value.item.word)
  let cursor = 0
  while (cursor < chars.length) {
    if (!isLetterChar(chars[cursor]!)) {
      cursor++
      continue
    }
    const start = cursor
    while (cursor < chars.length && isLetterChar(chars[cursor]!)) cursor++
    let hiddenCount = 0
    for (let i = start; i < cursor; i++) {
      if (nextIndices.has(i)) hiddenCount++
    }
    if (hiddenCount > 0 && hiddenCount === cursor - start) {
      notice.value = t('teacher.missingLettersEditor.pickerNotice.needVisibleLetter')
      return
    }
  }

  const spans = mergeLetterIndicesToGaps([...nextIndices])
  if (spans.some((gap) => gap.end - gap.start > MAX_MISSING_LETTERS_GAP_LENGTH)) {
    notice.value = t('teacher.missingLettersEditor.pickerNotice.maxGapLength', { max: MAX_MISSING_LETTERS_GAP_LENGTH })
    return
  }
  if (spans.length > MAX_MISSING_LETTERS_GAPS_PER_WORD) {
    notice.value = t('teacher.missingLettersEditor.pickerNotice.maxGaps', { max: MAX_MISSING_LETTERS_GAPS_PER_WORD })
    return
  }
  const existingBySpan = new Map(block.value.item.gaps.map((gap) => [`${gap.start}:${gap.end}`, gap.distractors]))
  const merged = spans.map((span) => ({
    start: span.start,
    end: span.end,
    distractors: [...(existingBySpan.get(`${span.start}:${span.end}`) ?? [])],
  }))
  store.setMissingLettersGaps(props.index, merged)
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.combo-ml-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.combo-ml-editor__label {
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}

.combo-ml-editor__input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid rgb(var(--rgb-night) / 0.18);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.combo-ml-editor__picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgb(var(--rgb-night) / 0.1);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.04);
}

.combo-ml-editor__picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.combo-ml-editor__clear {
  padding: 6px 10px;
  border: 1px solid rgb(var(--rgb-night) / 0.16);
  border-radius: var(--radius-xs);
  background: var(--color-white);
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-xs);
  font-weight: 600;
  cursor: pointer;
}

.combo-ml-editor__tiles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.combo-ml-editor__tile {
  display: grid;
  place-items: center;
  min-width: 36px;
  height: 40px;
  padding: 0 8px;
  border: 2px solid rgb(var(--rgb-night) / 0.16);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;
  cursor: pointer;

  &--hidden {
    border-color: var(--color-orange-dark);
    border-style: dashed;
    background: rgb(var(--rgb-orange) / 0.16);
    color: var(--color-text);
  }
}

.combo-ml-editor__sep {
  padding: 0 2px;
  font-size: var(--text-l);
  font-weight: 600;
}

.combo-ml-editor__preview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: var(--text-s);
}

.combo-ml-editor__preview-label {
  color: var(--color-text-muted);
  font-size: var(--text-s);
}

.combo-ml-editor__preview-word {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-weight: 700;
}

.combo-ml-editor__blank {
  display: inline-block;
  width: 20px;
  height: 2px;
  margin: 0 2px;
  background: var(--color-orange-dark);
  vertical-align: baseline;
}

.combo-ml-editor__notice {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}

.combo-ml-editor__mode {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.combo-ml-editor__mode-options {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.combo-ml-editor__mode-option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-s);
  cursor: pointer;
}

.combo-ml-editor__choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgb(var(--rgb-night) / 0.1);
  border-radius: var(--radius-s);
}

.combo-ml-editor__gap-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.combo-ml-editor__gap-answer {
  display: inline-flex;
  align-self: flex-start;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-green) / 0.18);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 700;
}

.combo-ml-editor__distractors {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.combo-ml-editor__distractor-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.combo-ml-editor__distractor-input {
  width: 68px;
  min-height: 40px;
  padding: 6px 8px;
  border: 1px solid rgb(var(--rgb-night) / 0.18);
  border-radius: var(--radius-xs);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  text-align: center;

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.combo-ml-editor__icon-remove {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid rgb(var(--rgb-night) / 0.14);
  border-radius: var(--radius-xs);
  background: var(--color-white);
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-m);
  cursor: pointer;
}

.combo-ml-editor__add-distractor {
  @include editor-add-button-small;
}

.combo-ml-editor__error {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}
</style>
