<template>
  <li v-if="block" class="combo-block-card">
    <div class="combo-block-card__head">
      <div class="combo-block-card__meta">
        <span class="combo-block-card__number">{{ t('teacher.comboEditor.blockLabel', { n: index + 1 }) }}</span>
        <span class="combo-block-card__badge">{{ t(`gameTypes.${block.kind}.name`) }}</span>
        <span v-if="blockWeight > 1" class="combo-block-card__weight">
          {{ t('teacher.comboEditor.blockWeight', { count: blockWeight }) }}
        </span>
      </div>
      <div class="combo-block-card__controls">
        <button
          class="combo-block-card__move"
          type="button"
          :disabled="index === 0 || disabled"
          :aria-label="t('teacher.comboEditor.moveUp')"
          @click="store.moveBlock(index, index - 1)"
        >
          ↑
        </button>
        <button
          class="combo-block-card__move"
          type="button"
          :disabled="isLast || disabled"
          :aria-label="t('teacher.comboEditor.moveDown')"
          @click="store.moveBlock(index, index + 1)"
        >
          ↓
        </button>
        <button
          class="combo-block-card__remove"
          type="button"
          :disabled="!canRemove || disabled"
          @click="store.removeBlock(index)"
        >
          {{ t('teacher.comboEditor.removeBlock') }}
        </button>
      </div>
    </div>

    <p class="combo-block-card__kind-hint">{{ t(`teacher.comboEditor.kindHints.${block.kind}`) }}</p>

    <template v-if="block.kind === 'quiz'">
      <label class="combo-block-card__sub-label" :for="`combo-quiz-text-${index}`">
        {{ t('teacher.comboEditor.questionTextLabel') }}
      </label>
      <textarea
        :id="`combo-quiz-text-${index}`"
        v-model="block.question.text"
        class="combo-block-card__textarea"
        rows="2"
        :maxlength="QUESTION_TEXT_MAX_LENGTH"
        :placeholder="t('teacher.comboEditor.quizPlaceholder')"
        :disabled="disabled"
        :aria-invalid="fieldError(`blocks.${index}.question.text`) !== undefined"
        :aria-describedby="fieldError(`blocks.${index}.question.text`) ? comboErrorId(`blocks.${index}.question.text`) : undefined"
      />
      <p v-if="fieldError(`blocks.${index}.question.text`)" :id="comboErrorId(`blocks.${index}.question.text`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.question.text`) }}
      </p>

      <ImageField
        variant="question"
        :image-url="store.imageUrlOf(block.question.imageId)"
        :source-file="store.imageSourceOf(block.question.imageId)"
        :label="t('teacher.comboEditor.blockImageLabel', { n: index + 1 })"
        :disabled="disabled"
        :upload="uploadImage"
        @change="(img, src) => store.setBlockImage(index, img, src)"
      />

      <ul class="combo-block-card__options">
        <li v-for="(option, optIndex) in block.question.options" :key="optIndex" class="combo-block-card__option-item">
          <div class="combo-block-card__option">
            <label class="combo-block-card__check">
              <input
                :checked="option.isCorrect"
                :type="block.question.options.length === MIN_OPTIONS ? 'radio' : 'checkbox'"
                :name="block.question.options.length === MIN_OPTIONS ? `combo-${index}-correct` : undefined"
                :disabled="disabled || isQuizOptionLocked(optIndex)"
                :title="isQuizOptionLocked(optIndex) ? t('teacher.quizEditor.correctLocked') : undefined"
                :aria-label="t('teacher.comboEditor.optionCorrectAria', { n: optIndex + 1 })"
                @change="changeQuizOption(optIndex)"
              >
            </label>
            <input
              v-model="option.text"
              class="combo-block-card__input"
              type="text"
              :maxlength="OPTION_TEXT_MAX_LENGTH"
              :placeholder="t('teacher.comboEditor.optionPlaceholder', { n: optIndex + 1 })"
              :aria-label="t('teacher.comboEditor.optionPlaceholder', { n: optIndex + 1 })"
              :disabled="disabled"
              :aria-invalid="fieldError(`blocks.${index}.question.options.${optIndex}.text`) !== undefined"
              :aria-describedby="fieldError(`blocks.${index}.question.options.${optIndex}.text`) ? comboErrorId(`blocks.${index}.question.options.${optIndex}.text`) : undefined"
            >
            <button
              class="combo-block-card__icon-remove"
              type="button"
              :disabled="!store.canRemoveQuizOption(index, optIndex) || disabled"
              :aria-label="t('teacher.comboEditor.removeOption')"
              @click="store.removeQuizOption(index, optIndex)"
            >
              ×
            </button>
          </div>
          <p
            v-if="fieldError(`blocks.${index}.question.options.${optIndex}.text`)"
            :id="comboErrorId(`blocks.${index}.question.options.${optIndex}.text`)"
            class="combo-block-card__error"
            role="alert"
          >
            {{ fieldError(`blocks.${index}.question.options.${optIndex}.text`) }}
          </p>
        </li>
      </ul>
      <p v-if="fieldError(`blocks.${index}.question.options`)" :id="comboErrorId(`blocks.${index}.question.options`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.question.options`) }}
      </p>

      <button
        v-if="block.question.options.length < MAX_OPTIONS"
        class="combo-block-card__sub-add"
        type="button"
        :disabled="disabled"
        @click="store.addQuizOption(index)"
      >
        {{ t('teacher.comboEditor.addOption') }}
      </button>
    </template>

    <template v-else-if="block.kind === 'truefalse'">
      <label class="combo-block-card__sub-label" :for="`combo-tf-text-${index}`">
        {{ t('teacher.comboEditor.statementLabel') }}
      </label>
      <textarea
        :id="`combo-tf-text-${index}`"
        v-model="block.item.statement"
        class="combo-block-card__textarea"
        rows="2"
        :maxlength="TRUE_FALSE_STATEMENT_MAX_LENGTH"
        :placeholder="t('teacher.comboEditor.statementPlaceholder')"
        :disabled="disabled"
        :aria-invalid="fieldError(`blocks.${index}.item.statement`) !== undefined"
        :aria-describedby="fieldError(`blocks.${index}.item.statement`) ? comboErrorId(`blocks.${index}.item.statement`) : undefined"
      />
      <p v-if="fieldError(`blocks.${index}.item.statement`)" :id="comboErrorId(`blocks.${index}.item.statement`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.item.statement`) }}
      </p>

      <div class="combo-block-card__tf-choices">
        <label class="combo-block-card__tf-choice">
          <input
            type="radio"
            :name="`combo-tf-answer-${index}`"
            :checked="block.item.answer === true"
            :disabled="disabled"
            @change="block.item.answer = true"
          >
          <span>{{ t('play.trueFalse.yes') }}</span>
        </label>
        <label class="combo-block-card__tf-choice">
          <input
            type="radio"
            :name="`combo-tf-answer-${index}`"
            :checked="block.item.answer === false"
            :disabled="disabled"
            @change="block.item.answer = false"
          >
          <span>{{ t('play.trueFalse.no') }}</span>
        </label>
      </div>
    </template>

    <template v-else-if="block.kind === 'shortanswer'">
      <label class="combo-block-card__sub-label" :for="`combo-sa-text-${index}`">
        {{ t('teacher.shortAnswerEditor.questionTextLabel') }}
      </label>
      <textarea
        :id="`combo-sa-text-${index}`"
        v-model="block.question.text"
        class="combo-block-card__textarea"
        rows="2"
        :maxlength="SHORT_ANSWER_QUESTION_MAX_LENGTH"
        :placeholder="t('teacher.shortAnswerEditor.questionTextPlaceholder')"
        :disabled="disabled"
        :aria-invalid="fieldError(`blocks.${index}.question.text`) !== undefined"
        :aria-describedby="fieldError(`blocks.${index}.question.text`) ? comboErrorId(`blocks.${index}.question.text`) : undefined"
      />
      <p v-if="fieldError(`blocks.${index}.question.text`)" :id="comboErrorId(`blocks.${index}.question.text`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.question.text`) }}
      </p>

      <ImageField
        variant="question"
        :image-url="store.imageUrlOf(block.question.imageId)"
        :source-file="store.imageSourceOf(block.question.imageId)"
        :label="t('teacher.comboEditor.blockImageLabel', { n: index + 1 })"
        :disabled="disabled"
        :upload="uploadImage"
        @change="(img, src) => store.setBlockImage(index, img, src)"
      />

      <label class="combo-block-card__sub-label" :for="`combo-sa-ans-${index}`">
        {{ t('teacher.shortAnswerEditor.answerLabel') }}
      </label>
      <input
        :id="`combo-sa-ans-${index}`"
        v-model="block.question.answers[0]"
        class="combo-block-card__input"
        type="text"
        :maxlength="SHORT_ANSWER_TEXT_MAX_LENGTH"
        :placeholder="t('teacher.shortAnswerEditor.answerPlaceholder')"
        :disabled="disabled"
        :aria-invalid="fieldError(`blocks.${index}.question.answers.0`) !== undefined"
        :aria-describedby="fieldError(`blocks.${index}.question.answers.0`) ? comboErrorId(`blocks.${index}.question.answers.0`) : undefined"
      >
      <p v-if="fieldError(`blocks.${index}.question.answers.0`)" :id="comboErrorId(`blocks.${index}.question.answers.0`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.question.answers.0`) }}
      </p>

      <div v-if="block.question.answers.length > 1" class="combo-block-card__synonym">
        <div class="combo-block-card__synonym-head">
          <label class="combo-block-card__sub-label" :for="`combo-sa-syn-${index}`">
            {{ t('teacher.shortAnswerEditor.synonymLabel') }}
          </label>
          <button
            class="combo-block-card__remove"
            type="button"
            :disabled="disabled"
            @click="store.removeShortAnswerSynonym(index)"
          >
            {{ t('teacher.shortAnswerEditor.removeSynonym') }}
          </button>
        </div>
        <input
          :id="`combo-sa-syn-${index}`"
          v-model="block.question.answers[1]"
          class="combo-block-card__input"
          type="text"
          :maxlength="SHORT_ANSWER_TEXT_MAX_LENGTH"
          :placeholder="t('teacher.shortAnswerEditor.synonymPlaceholder')"
          :disabled="disabled"
          :aria-invalid="fieldError(`blocks.${index}.question.answers.1`) !== undefined"
          :aria-describedby="fieldError(`blocks.${index}.question.answers.1`) ? comboErrorId(`blocks.${index}.question.answers.1`) : undefined"
        >
        <p v-if="fieldError(`blocks.${index}.question.answers.1`)" :id="comboErrorId(`blocks.${index}.question.answers.1`)" class="combo-block-card__error" role="alert">
          {{ fieldError(`blocks.${index}.question.answers.1`) }}
        </p>
      </div>
      <button
        v-else
        class="combo-block-card__sub-add"
        type="button"
        :disabled="disabled"
        @click="store.addShortAnswerSynonym(index)"
      >
        {{ t('teacher.shortAnswerEditor.addSynonym') }}
      </button>
    </template>

    <template v-else-if="block.kind === 'anagram'">
      <label class="combo-block-card__sub-label" :for="`combo-anagram-word-${index}`">
        {{ t('teacher.comboEditor.anagramWordLabel') }}
      </label>
      <input
        :id="`combo-anagram-word-${index}`"
        v-model="block.item.word"
        class="combo-block-card__input"
        type="text"
        :maxlength="ANAGRAM_WORD_MAX_LENGTH"
        :placeholder="t('teacher.comboEditor.anagramWordPlaceholder')"
        :disabled="disabled"
        :aria-invalid="fieldError(`blocks.${index}.item.word`) !== undefined"
        :aria-describedby="fieldError(`blocks.${index}.item.word`) ? comboErrorId(`blocks.${index}.item.word`) : undefined"
      >
      <p v-if="fieldError(`blocks.${index}.item.word`)" :id="comboErrorId(`blocks.${index}.item.word`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.item.word`) }}
      </p>

      <label class="combo-block-card__sub-label" :for="`combo-anagram-hint-${index}`">
        {{ t('teacher.comboEditor.anagramHintLabel') }}
      </label>
      <input
        :id="`combo-anagram-hint-${index}`"
        v-model="block.item.hint"
        class="combo-block-card__input"
        type="text"
        :maxlength="ANAGRAM_HINT_MAX_LENGTH"
        :placeholder="t('teacher.comboEditor.anagramHintPlaceholder')"
        :disabled="disabled"
        :aria-invalid="fieldError(`blocks.${index}.item.hint`) !== undefined"
        :aria-describedby="fieldError(`blocks.${index}.item.hint`) ? comboErrorId(`blocks.${index}.item.hint`) : undefined"
      >
      <p v-if="fieldError(`blocks.${index}.item.hint`)" :id="comboErrorId(`blocks.${index}.item.hint`)" class="combo-block-card__error" role="alert">
        {{ fieldError(`blocks.${index}.item.hint`) }}
      </p>
    </template>

    <ComboMissingLettersBlockEditor
      v-else-if="block.kind === 'missingletters'"
      :index="index"
      :disabled="disabled"
      :field-error="fieldError"
      :upload-image="uploadImage"
    />

    <ComboRankOrderBlockEditor
      v-else-if="block.kind === 'rankorder'"
      :index="index"
      :disabled="disabled"
      :field-error="fieldError"
      :upload-image="uploadImage"
    />
  </li>
</template>

<script setup lang="ts">
import {
  ANAGRAM_HINT_MAX_LENGTH,
  ANAGRAM_WORD_MAX_LENGTH,
  MAX_OPTIONS,
  MIN_OPTIONS,
  OPTION_TEXT_MAX_LENGTH,
  QUESTION_TEXT_MAX_LENGTH,
  SHORT_ANSWER_QUESTION_MAX_LENGTH,
  SHORT_ANSWER_TEXT_MAX_LENGTH,
  TRUE_FALSE_STATEMENT_MAX_LENGTH,
} from '@nataskium/shared/schemas'
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { UploadedImage } from '@/entities/quiz'
import { ImageField } from '@/features/image-field'
import { comboErrorId } from '../comboErrors'
import { useComboEditorStore } from '../store'
import ComboMissingLettersBlockEditor from './ComboMissingLettersBlockEditor.vue'
import ComboRankOrderBlockEditor from './ComboRankOrderBlockEditor.vue'

const props = defineProps<{
  index: number
  isLast: boolean
  canRemove: boolean
  disabled: boolean
  fieldError: (path: string) => string | undefined
  uploadImage: (file: File) => Promise<UploadedImage>
}>()

const { t } = useI18n()
const store = useComboEditorStore()
const block = computed(() => store.activity.blocks[props.index])
const blockWeight = computed(() => {
  const current = block.value
  if (!current) return 1
  if (current.kind === 'missingletters') return Math.max(1, current.item.gaps.length)
  if (current.kind === 'rankorder') return current.content.items.length
  return 1
})

// Последний верный нельзя снять, последний неверный нельзя отметить — как в quiz-editor
function isQuizOptionLocked(optionIndex: number): boolean {
  const current = block.value
  if (!current || current.kind !== 'quiz') return false
  const option = current.question.options[optionIndex]
  if (!option || current.question.options.length === MIN_OPTIONS) return false
  const correctCount = current.question.options.filter((item) => item.isCorrect).length
  return option.isCorrect ? correctCount === 1 : correctCount === current.question.options.length - 1
}
function changeQuizOption(optionIndex: number): void {
  const current = block.value
  if (!current || current.kind !== 'quiz' || isQuizOptionLocked(optionIndex)) return
  const { options } = current.question
  if (options.length === MIN_OPTIONS) {
    options.forEach((option, index) => { option.isCorrect = index === optionIndex })
    return
  }
  const option = options[optionIndex]
  if (option) option.isCorrect = !option.isCorrect
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.combo-block-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.combo-block-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.combo-block-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.combo-block-card__number {
  font-size: var(--text-m);
  font-weight: 700;
  color: var(--color-blue-dark);
}

.combo-block-card__badge {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.12);
  color: var(--color-blue-dark);
  font-size: var(--text-xs);
  font-weight: 700;
}

.combo-block-card__weight {
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-xs);
  font-weight: 700;
}

.combo-block-card__kind-hint {
  margin: 0 0 2px;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.combo-block-card__controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.combo-block-card__move {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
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

.combo-block-card__remove {
  @include editor-remove-button;
}

.combo-block-card__sub-label {
  font-size: var(--text-s);
  font-weight: 600;
  color: var(--color-text-muted);
}

.combo-block-card__input,
.combo-block-card__textarea {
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

.combo-block-card__textarea {
  min-height: 76px;
  resize: vertical;
  line-height: 1.45;
}

.combo-block-card__options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.combo-block-card__option {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  align-items: center;
  gap: 6px;
}

.combo-block-card__check {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  cursor: pointer;

  input {
    width: 22px;
    height: 22px;
    accent-color: var(--color-green-dark);
    cursor: pointer;
  }
}

.combo-block-card__icon-remove {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid rgb(var(--rgb-blue) / 0.24);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-xl);
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.combo-block-card__sub-add {
  align-self: flex-start;
  min-height: 44px;
  padding: 0 14px;
  border: 1px dashed rgb(var(--rgb-blue) / 0.4);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.05);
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

.combo-block-card__tf-choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 4px;
}

.combo-block-card__tf-choice {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 8px 12px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-m);
  background: var(--color-white);
  font-size: var(--text-m);
  font-weight: 700;
  cursor: pointer;

  input {
    accent-color: var(--color-green-dark);
  }

  &:has(input:checked) {
    border-color: var(--color-green-dark);
    background: rgb(var(--rgb-green) / 0.14);
  }
}

.combo-block-card__synonym {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.combo-block-card__synonym-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.combo-block-card__error {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}
</style>
