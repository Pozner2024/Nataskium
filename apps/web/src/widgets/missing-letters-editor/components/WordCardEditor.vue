<template>
  <li class="word-card-editor">
    <div class="word-card-editor__head">
      <span class="word-card-editor__number">
        {{ t('teacher.missingLettersEditor.wordLabel', { n: index + 1 }) }}
      </span>
      <div class="word-card-editor__controls">
        <button
          class="word-card-editor__move"
          type="button"
          :disabled="index === 0 || disabled"
          :aria-label="t('teacher.missingLettersEditor.moveUp')"
          @click="emit('moveUp')"
        >
          ↑
        </button>
        <button
          class="word-card-editor__move"
          type="button"
          :disabled="index === totalWords - 1 || disabled"
          :aria-label="t('teacher.missingLettersEditor.moveDown')"
          @click="emit('moveDown')"
        >
          ↓
        </button>
        <button
          class="word-card-editor__remove"
          type="button"
          :disabled="!canRemove || disabled"
          @click="emit('remove')"
        >
          {{ t('teacher.missingLettersEditor.removeWord') }}
        </button>
      </div>
    </div>

    <label class="word-card-editor__label" :for="`missing-letters-word-${index}`">
      {{ t('teacher.missingLettersEditor.wordFieldLabel') }}
    </label>
    <input
      :id="`missing-letters-word-${index}`"
      :value="item.word"
      class="word-card-editor__input"
      type="text"
      :maxlength="MISSING_LETTERS_WORD_MAX_LENGTH"
      :placeholder="t('teacher.missingLettersEditor.wordPlaceholder')"
      :disabled="disabled"
      :aria-invalid="errorOf(`content.items.${index}.word`) !== undefined"
      :aria-describedby="errorOf(`content.items.${index}.word`) ? `missing-letters-word-${index}-error` : undefined"
      @input="emit('updateWord', ($event.target as HTMLInputElement).value)"
    >
    <p
      v-if="errorOf(`content.items.${index}.word`)"
      :id="`missing-letters-word-${index}-error`"
      class="word-card-editor__error"
      role="alert"
    >
      {{ errorOf(`content.items.${index}.word`) }}
    </p>

    <LetterGapPicker
      v-if="hasLetters"
      :text="item.word"
      :gaps="item.gaps"
      :max-gaps="MAX_MISSING_LETTERS_GAPS_PER_WORD"
      :max-total-allowed="maxTotalAllowed"
      :label="t('teacher.missingLettersEditor.tapLettersHint')"
      :disabled="disabled"
      @update:gaps="emit('updateGaps', $event)"
    />
    <p v-if="errorOf(`content.items.${index}.gaps`)" class="word-card-editor__error" role="alert">
      {{ errorOf(`content.items.${index}.gaps`) }}
    </p>

    <GapChoicesEditor
      v-if="answerMode === 'choices' && item.gaps.length > 0"
      :text="item.word"
      :gaps="item.gaps"
      :id-prefix="`ml-word-${index}`"
      :error-base-path="`content.items.${index}.gaps`"
      :error-of="errorOf"
      :disabled="disabled"
      @update-distractor="(gapIndex, dIndex, val) => emit('updateDistractor', gapIndex, dIndex, val)"
      @add-distractor="emit('addDistractor', $event)"
      @remove-distractor="(gapIndex, dIndex) => emit('removeDistractor', gapIndex, dIndex)"
      @auto-fill="emit('autoFill', $event)"
    />

    <div v-if="isHintVisible" class="word-card-editor__extra">
      <div class="word-card-editor__extra-head">
        <label class="word-card-editor__label" :for="`missing-letters-hint-${index}`">
          {{ t('teacher.missingLettersEditor.hintFieldLabel') }}
        </label>
        <button
          class="word-card-editor__extra-hide"
          type="button"
          :disabled="disabled"
          @click="removeHint"
        >
          {{ t('teacher.missingLettersEditor.removeWord') }}
        </button>
      </div>
      <input
        :id="`missing-letters-hint-${index}`"
        :value="item.hint"
        class="word-card-editor__input"
        type="text"
        :maxlength="MISSING_LETTERS_HINT_MAX_LENGTH"
        :placeholder="t('teacher.missingLettersEditor.hintPlaceholder')"
        :disabled="disabled"
        :aria-invalid="errorOf(`content.items.${index}.hint`) !== undefined"
        :aria-describedby="errorOf(`content.items.${index}.hint`) ? `missing-letters-hint-${index}-error` : undefined"
        @input="emit('updateHint', ($event.target as HTMLInputElement).value)"
      >
      <p v-if="errorOf(`content.items.${index}.hint`)" :id="`missing-letters-hint-${index}-error`" class="word-card-editor__error" role="alert">
        {{ errorOf(`content.items.${index}.hint`) }}
      </p>
    </div>

    <div v-if="isImageVisible" class="word-card-editor__extra">
      <ImageField
        class="word-card-editor__image"
        variant="question"
        :image-url="imageUrl"
        :source-file="sourceFile"
        :label="t('teacher.missingLettersEditor.wordImageLabel', { n: index + 1 })"
        :disabled="disabled"
        :upload="upload"
        @change="(image, source) => emit('changeImage', image, source)"
      />
      <p v-if="errorOf(`content.items.${index}.imageId`)" class="word-card-editor__error" role="alert">
        {{ errorOf(`content.items.${index}.imageId`) }}
      </p>
    </div>

    <div v-if="!isHintVisible || !isImageVisible" class="word-card-editor__extras-bar">
      <button
        v-if="!isHintVisible"
        class="word-card-editor__extra-btn"
        type="button"
        :disabled="disabled"
        @click="showHint = true"
      >
        + {{ t('teacher.missingLettersEditor.addHintButton') }}
      </button>
      <button
        v-if="!isImageVisible"
        class="word-card-editor__extra-btn"
        type="button"
        :disabled="disabled"
        @click="showImage = true"
      >
        + {{ t('teacher.missingLettersEditor.addImageButton') }}
      </button>
    </div>
  </li>
</template>

<script setup lang="ts">
import { isLetterChar, toCodePoints } from '@nataskium/shared/missing-letters'
import {
  MAX_MISSING_LETTERS_GAPS_PER_WORD,
  MISSING_LETTERS_HINT_MAX_LENGTH,
  MISSING_LETTERS_WORD_MAX_LENGTH,
  type MissingLettersAnswerMode,
  type MissingLettersGap,
  type MissingLettersWordItem,
} from '@nataskium/shared/schemas'
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import type { UploadedImage } from '@/entities/quiz'
import { ImageField } from '@/features/image-field'
import GapChoicesEditor from './GapChoicesEditor.vue'
import LetterGapPicker from './LetterGapPicker.vue'

const props = defineProps<{
  item: MissingLettersWordItem
  index: number
  totalWords: number
  canRemove: boolean
  answerMode: MissingLettersAnswerMode
  maxTotalAllowed: number
  imageUrl: string | null
  sourceFile: File | null
  disabled: boolean
  upload: (file: File) => Promise<UploadedImage>
  errorOf: (path: string) => string | undefined
}>()

const emit = defineEmits<{
  moveUp: []
  moveDown: []
  remove: []
  updateWord: [value: string]
  updateHint: [value: string]
  updateGaps: [gaps: MissingLettersGap[]]
  updateDistractor: [gapIndex: number, distractorIndex: number, value: string]
  addDistractor: [gapIndex: number]
  removeDistractor: [gapIndex: number, distractorIndex: number]
  autoFill: [gapIndex: number]
  changeImage: [image: UploadedImage | null, source?: File]
}>()

const { t } = useI18n()
const showHint = ref(false)
const showImage = ref(false)

const hasLetters = computed(() => toCodePoints(props.item.word).filter(isLetterChar).length >= 2)
const isHintVisible = computed(
  () => showHint.value || props.item.hint.length > 0 || props.errorOf(`content.items.${props.index}.hint`) !== undefined,
)
const isImageVisible = computed(
  () =>
    showImage.value ||
    props.item.imageId !== null ||
    props.imageUrl !== null ||
    props.errorOf(`content.items.${props.index}.imageId`) !== undefined,
)

function removeHint(): void {
  showHint.value = false
  emit('updateHint', '')
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.word-card-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.word-card-editor__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.word-card-editor__number {
  font-size: var(--text-m);
  font-weight: 700;
  color: var(--color-blue-dark);
}

.word-card-editor__controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.word-card-editor__move {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid rgb(var(--rgb-blue) / 0.24);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.word-card-editor__remove {
  @include editor-remove-button;
}

.word-card-editor__label {
  font-size: var(--text-s);
  font-weight: 600;
  color: var(--color-text-muted);
}

.word-card-editor__input {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.26);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);

  &:focus {
    outline: 3px solid rgb(var(--rgb-blue) / 0.24);
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.word-card-editor__extra {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.word-card-editor__extra-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.word-card-editor__extra-hide {
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
}

.word-card-editor__extras-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.word-card-editor__extra-btn {
  min-height: 38px;
  padding: 0 14px;
  border: 1px dashed rgb(var(--rgb-blue) / 0.36);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.04);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.word-card-editor__image {
  margin-top: 2px;
}

.word-card-editor__error {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.4;

  &::before {
    content: '!';
    flex: none;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-size: var(--text-xs);
    font-weight: 700;
  }
}
</style>
