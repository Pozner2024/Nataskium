<template>
  <div v-if="gaps.length > 0" class="gap-choices-editor">
    <div class="gap-choices-editor__summary">
      <div class="gap-choices-editor__summary-text">
        <p class="gap-choices-editor__summary-title">
          {{ t('teacher.missingLettersEditor.choicesAutoReady', { count: gaps.length }) }}
        </p>
        <div v-if="!isExpanded" class="gap-choices-editor__preview-chips">
          <span
            v-for="gap in gaps"
            :key="`${gap.start}-${gap.end}`"
            class="gap-choices-editor__preview-chip"
          >
            <strong>{{ gapAnswer(gap) }}</strong>
            <span v-if="gap.distractors.length > 0" class="gap-choices-editor__preview-alt">
              / {{ gap.distractors.join(', ') }}
            </span>
          </span>
        </div>
      </div>

      <button
        class="gap-choices-editor__toggle"
        type="button"
        :aria-expanded="isExpanded"
        @click="isOpen = !isOpen"
      >
        {{ isExpanded ? t('teacher.missingLettersEditor.hideChoices') : t('teacher.missingLettersEditor.editChoices') }}
      </button>
    </div>

    <template v-if="isExpanded">
      <p class="gap-choices-editor__title">{{ t('teacher.missingLettersEditor.choicesTitle') }}</p>

      <ul class="gap-choices-editor__list">
        <li v-for="(gap, gapIndex) in gaps" :key="`${gap.start}-${gap.end}`" class="gap-choices-editor__item">
          <div class="gap-choices-editor__head">
            <div class="gap-choices-editor__correct">
              <span class="gap-choices-editor__badge">{{ gapAnswer(gap) }}</span>
              <span v-if="showContext" class="gap-choices-editor__context">{{ gapContext(gap) }}</span>
            </div>
            <button
              class="gap-choices-editor__auto"
              type="button"
              :disabled="disabled"
              @click="emit('autoFill', gapIndex)"
            >
              {{ t('teacher.missingLettersEditor.autoDistractors') }}
            </button>
          </div>

          <div class="gap-choices-editor__inputs">
            <div
              v-for="(distractor, dIndex) in gap.distractors"
              :key="dIndex"
              class="gap-choices-editor__input-wrap"
            >
              <input
                :id="`${idPrefix}-gap-${gapIndex}-d-${dIndex}`"
                :value="distractor"
                class="gap-choices-editor__input"
                type="text"
                :maxlength="MAX_MISSING_LETTERS_OPTION_LENGTH"
                :placeholder="t('teacher.missingLettersEditor.distractorPlaceholder')"
                :aria-label="t('teacher.missingLettersEditor.distractorAria', { n: dIndex + 1 })"
                :disabled="disabled"
                :aria-invalid="errorOf(`${errorBasePath}.${gapIndex}.distractors.${dIndex}`) !== undefined"
                :aria-describedby="gapDistractorError(gapIndex) ? `${idPrefix}-gap-${gapIndex}-error` : undefined"
                @input="emit('updateDistractor', gapIndex, dIndex, ($event.target as HTMLInputElement).value)"
              >
              <button
                v-if="gap.distractors.length > 1"
                class="gap-choices-editor__remove"
                type="button"
                :disabled="disabled"
                :aria-label="t('teacher.missingLettersEditor.removeDistractor')"
                @click="emit('removeDistractor', gapIndex, dIndex)"
              >
                ×
              </button>
            </div>

            <button
              v-if="gap.distractors.length < MAX_MISSING_LETTERS_DISTRACTORS"
              class="gap-choices-editor__add"
              type="button"
              :disabled="disabled"
              @click="emit('addDistractor', gapIndex)"
            >
              + {{ t('teacher.missingLettersEditor.addDistractor') }}
            </button>
          </div>

          <p v-if="gapDistractorError(gapIndex)" :id="`${idPrefix}-gap-${gapIndex}-error`" class="gap-choices-editor__error" role="alert">
            {{ gapDistractorError(gapIndex) }}
          </p>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { isLetterChar, toCodePoints } from '@nataskium/shared/missing-letters'
import {
  MAX_MISSING_LETTERS_DISTRACTORS,
  MAX_MISSING_LETTERS_OPTION_LENGTH,
  type MissingLettersGap,
} from '@nataskium/shared/schemas'
import { computed, ref } from 'vue'
import { useI18n } from '#imports'

const props = withDefaults(
  defineProps<{
    text: string
    gaps: readonly MissingLettersGap[]
    idPrefix: string
    errorBasePath: string
    errorOf: (path: string) => string | undefined
    disabled?: boolean
    showContext?: boolean
  }>(),
  { disabled: false, showContext: false },
)

const emit = defineEmits<{
  updateDistractor: [gapIndex: number, distractorIndex: number, value: string]
  addDistractor: [gapIndex: number]
  removeDistractor: [gapIndex: number, distractorIndex: number]
  autoFill: [gapIndex: number]
}>()

const { t } = useI18n()
const isOpen = ref(false)
const chars = computed(() => toCodePoints(props.text))

function gapAnswer(gap: MissingLettersGap): string {
  return chars.value.slice(gap.start, gap.end).join('')
}

function gapContext(gap: MissingLettersGap): string {
  const list = chars.value
  let wordStart = gap.start
  while (wordStart > 0 && isLetterChar(list[wordStart - 1]!)) wordStart--
  let wordEnd = gap.end
  while (wordEnd < list.length && isLetterChar(list[wordEnd]!)) wordEnd++
  const before = list.slice(wordStart, gap.start).join('')
  const after = list.slice(gap.end, wordEnd).join('')
  return `${before}_${after}`
}

function gapDistractorError(gapIndex: number): string | undefined {
  const gap = props.gaps[gapIndex]
  if (!gap) return undefined
  const groupError = props.errorOf(`${props.errorBasePath}.${gapIndex}.distractors`)
  if (groupError) return groupError
  for (let i = 0; i < gap.distractors.length; i++) {
    const itemError = props.errorOf(`${props.errorBasePath}.${gapIndex}.distractors.${i}`)
    if (itemError) return itemError
  }
  return undefined
}

const hasAnyError = computed(() => props.gaps.some((_, idx) => gapDistractorError(idx) !== undefined))
const isExpanded = computed(() => isOpen.value || hasAnyError.value)
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.gap-choices-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.03);
}

.gap-choices-editor__summary {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.gap-choices-editor__summary-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.gap-choices-editor__summary-title {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.35;
}

.gap-choices-editor__preview-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gap-choices-editor__preview-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: var(--radius-pill);
  background: var(--color-white);
  font-size: var(--text-s);
  color: var(--color-green-dark);
}

.gap-choices-editor__preview-alt {
  color: var(--color-text-muted);
  font-weight: 500;
}

.gap-choices-editor__toggle {
  flex: none;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid rgb(var(--rgb-blue) / 0.28);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  cursor: pointer;
}

.gap-choices-editor__title {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.gap-choices-editor__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gap-choices-editor__item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgb(var(--rgb-blue) / 0.12);

  &:first-child {
    padding-top: 0;
    border-top: 0;
  }
}

.gap-choices-editor__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gap-choices-editor__correct {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.gap-choices-editor__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  min-height: 28px;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-green) / 0.2);
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 700;
}

.gap-choices-editor__context {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gap-choices-editor__auto {
  min-height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.08);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-xs);
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.gap-choices-editor__inputs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.gap-choices-editor__input-wrap {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.gap-choices-editor__input {
  width: 72px;
  min-height: 40px;
  padding: 6px 10px;
  border: 1px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  text-align: center;

  &:focus {
    outline: 3px solid rgb(var(--rgb-blue) / 0.24);
    border-color: var(--color-blue);
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.gap-choices-editor__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 40px;
  border: 0;
  border-radius: var(--radius-s);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;
  cursor: pointer;
}

.gap-choices-editor__add {
  @include editor-add-button-small;
}

.gap-choices-editor__error {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}
</style>
