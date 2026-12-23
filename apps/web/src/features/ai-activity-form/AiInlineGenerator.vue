<template>
  <section class="ai-inline-generator" data-ai-inline :aria-label="t(`aiForm.inlineToggle.${kind}`)">
    <button
      type="button"
      class="ai-inline-generator__toggle"
      :disabled="isDisabled || (isLimitReached && !isOpen)"
      :aria-expanded="isOpen"
      aria-controls="ai-inline-panel"
      @click="isOpen = !isOpen"
    >
      <span class="ai-inline-generator__toggle-label">
        <svg class="ai-inline-generator__spark" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9-1.9 5.6-1.9-5.6-5.6-1.9 5.6-1.9z" />
          <path d="M19 15l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" />
        </svg>
        <span>{{ t(`aiForm.inlineToggle.${kind}`) }}</span>
      </span>
      <svg
        class="ai-inline-generator__chevron"
        :class="{ 'ai-inline-generator__chevron--open': isOpen }"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>

    <div v-if="isOpen" id="ai-inline-panel" class="ai-inline-generator__panel" :aria-busy="isGenerating">
      <EditorSettingsHint v-if="showCheatSheets" data-ai-inline-guide>
        <p>{{ t(`aiForm.inlineGuide.${guideKind}`) }}</p>
      </EditorSettingsHint>
      <p v-else-if="replacesContent" class="ai-inline-generator__replacement-note">
        {{ t(`aiForm.inlineGuide.${guideKind}`) }}
      </p>
      <div class="ai-inline-generator__field">
        <div class="ai-inline-generator__field-head">
          <label class="ai-inline-generator__label" for="ai-inline-prompt">
            {{ t('aiForm.promptLabel') }}
          </label>
          <span class="ai-inline-generator__counter" aria-hidden="true">
            {{ t('aiForm.promptCounter', { count: prompt.length, max: MAX_PROMPT_LENGTH }) }}
          </span>
        </div>
        <textarea
          id="ai-inline-prompt"
          ref="promptRef"
          v-model="prompt"
          class="ai-inline-generator__textarea"
          rows="3"
          :maxlength="MAX_PROMPT_LENGTH"
          :disabled="isDisabled"
          :placeholder="t('aiForm.promptPlaceholder')"
          :aria-invalid="promptError !== ''"
          :aria-describedby="promptError ? 'ai-inline-prompt-error' : undefined"
          @input="onPromptInput"
        />
        <p
          v-if="promptError"
          id="ai-inline-prompt-error"
          class="ai-inline-generator__error"
          role="alert"
        >
          {{ promptError }}
        </p>
      </div>

      <fieldset v-if="kind === COMBO_ACTIVITY" class="ai-inline-generator__fieldset">
        <legend class="ai-inline-generator__legend">
          {{ t('aiForm.comboKindsLabel') }}
        </legend>
        <div class="ai-inline-generator__chips">
          <label
            v-for="blockKind in COMBO_BLOCK_KINDS"
            :key="blockKind"
            class="ai-inline-generator__option"
          >
            <input
              class="ai-inline-generator__option-input"
              type="checkbox"
              :value="blockKind"
              :checked="comboKinds.includes(blockKind)"
              :disabled="isDisabled"
              @change="toggleComboKind(blockKind)"
            >
            <span class="ai-inline-generator__chip ai-inline-generator__chip--multi">{{ t(`gameTypes.${blockKind}.name`) }}</span>
          </label>
        </div>
        <p v-if="comboKindsError" class="ai-inline-generator__error" role="alert">{{ comboKindsError }}</p>
      </fieldset>

      <fieldset class="ai-inline-generator__fieldset">
        <legend class="ai-inline-generator__legend">
          {{ t('aiForm.ageLabel') }}
        </legend>
        <div class="ai-inline-generator__chips">
          <label
            v-for="age in AGE_RANGES"
            :key="age"
            class="ai-inline-generator__option"
          >
            <input
              class="ai-inline-generator__option-input"
              type="radio"
              name="ai-inline-age"
              :value="age"
              :checked="ageRange === age"
              :disabled="isDisabled"
              @change="chooseAgeRange(age)"
            >
            <span class="ai-inline-generator__chip">{{ t(`aiForm.ageOptions.${age}`) }}</span>
          </label>
        </div>
      </fieldset>

      <div class="ai-inline-generator__field">
        <label class="ai-inline-generator__label" for="ai-inline-count">
          {{ t(`aiForm.countLabel.${kind}`) }}
        </label>
        <div class="ai-inline-generator__count-row">
          <input
            id="ai-inline-count"
            ref="countRef"
            :value="countText"
            class="ai-inline-generator__number-input"
            type="number"
            inputmode="numeric"
            :min="countBounds.min"
            :max="countBounds.max"
            step="1"
            :disabled="isDisabled"
            :aria-invalid="countError !== ''"
            :aria-describedby="countError ? 'ai-inline-count-hint ai-inline-count-error' : 'ai-inline-count-hint'"
            @input="onCountInput(($event.target as HTMLInputElement).value)"
            @change="validateCount"
            @keydown.enter.prevent="onGenerate"
          >
          <span id="ai-inline-count-hint" class="ai-inline-generator__count-hint">
            {{ t('aiForm.countHint', { min: countBounds.min, max: countBounds.max }) }}
          </span>
        </div>
        <p
          v-if="countError"
          id="ai-inline-count-error"
          class="ai-inline-generator__error"
          role="alert"
        >
          {{ countError }}
        </p>
      </div>

      <div class="ai-inline-generator__field">
        <label class="ai-inline-generator__label" for="ai-inline-language">
          {{ t('aiForm.languageLabel') }}
        </label>
        <div class="ai-inline-generator__select-wrap">
          <select
            id="ai-inline-language"
            v-model="language"
            class="ai-inline-generator__select"
            :disabled="isDisabled"
            @change="clearStatus"
          >
            <option v-for="code in SUPPORTED_LOCALES" :key="code" :value="code">
              {{ LOCALE_LABELS[code] }}
            </option>
          </select>
          <svg class="ai-inline-generator__select-chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      </div>

      <button
        type="button"
        class="ai-inline-generator__submit"
        :disabled="isDisabled || isLimitReached"
        :aria-busy="isGenerating"
        @click="onGenerate"
      >
        <span v-if="isGenerating" class="ai-inline-generator__submit-busy" role="status">
          <span>{{ t('aiForm.generating') }}</span>
          <span class="ai-inline-generator__submit-hint">{{ t('aiForm.generatingHint') }}</span>
        </span>
        <template v-else>
          <span>{{ t(`aiForm.inlineSubmit.${kind}`) }}</span>
          <svg class="ai-inline-generator__submit-arrow" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12h15M13 6l6 6-6 6" />
          </svg>
        </template>
      </button>

      <p v-if="activeError" class="ai-inline-generator__error" role="alert">
        {{ activeError }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, isLocale, type Locale } from '@nataskium/shared/locales'
import {
  COMBO_ACTIVITY,
  COMBO_BLOCK_KINDS,
  MISSING_LETTERS_ACTIVITY,
  type AiGenerateInput,
  type AiGenerateResponse,
  type ComboBlockKind,
  type MissingLettersAnswerMode,
  type MissingLettersFormat,
} from '@nataskium/shared/schemas'
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useEditorCheatSheets } from '@/shared'
import { EditorSettingsHint } from '@/shared/editor'
import {
  AGE_RANGES,
  COUNT_BOUNDS,
  DEFAULT_ITEM_COUNT,
  LOCALE_LABELS,
  MAX_PROMPT_LENGTH,
  parseIntegerInRange,
  type AgeRange,
} from './constants'
import type { AiAuthorizedRunner } from './types'
import { useAiGenerate } from './useAiGenerate'

const props = withDefaults(
  defineProps<{
    kind: AiGenerateInput['kind']
    disabled?: boolean
    runAuthorized?: AiAuthorizedRunner
    maxCount?: number
    missingLettersFormat?: MissingLettersFormat
    missingLettersAnswerMode?: MissingLettersAnswerMode
  }>(),
  {
    disabled: false,
    runAuthorized: undefined,
    maxCount: undefined,
    missingLettersFormat: 'words',
    missingLettersAnswerMode: 'choices',
  },
)

const emit = defineEmits<{
  generated: [result: AiGenerateResponse]
}>()

const { t, locale } = useI18n()
const { visible: showCheatSheets } = useEditorCheatSheets()
const guideKind = computed(() => (
  props.kind === MISSING_LETTERS_ACTIVITY && props.missingLettersFormat === 'text' ? 'missingLettersText' : props.kind
))
const replacesContent = computed(() => (
  guideKind.value === 'fillblanks' || guideKind.value === 'groupsort' || guideKind.value === 'rankorder'
  || guideKind.value === 'missingLettersText'
))

const fallbackRunner: AiAuthorizedRunner = async () => {
  throw new Error('runAuthorized not provided')
}
const { isGenerating, errorMessage, clearError, generate } = useAiGenerate(props.runAuthorized ?? fallbackRunner)
const localError = ref('')
const activeError = computed(() => localError.value || errorMessage.value)

const isOpen = ref(false)
const comboKinds = ref<ComboBlockKind[]>([...COMBO_BLOCK_KINDS])
const comboKindsError = ref('')
const prompt = ref('')
const promptError = ref('')
const promptRef = ref<HTMLTextAreaElement | null>(null)

const ageRange = ref<AgeRange>('other')
const isLimitReached = computed(() => props.maxCount !== undefined && props.maxCount < COUNT_BOUNDS[props.kind].min)
const countBounds = computed(() => {
  const base = COUNT_BOUNDS[props.kind]
  if (props.maxCount === undefined) return base
  return { min: base.min, max: Math.max(base.min, Math.min(base.max, props.maxCount)) }
})
const initialCount = Math.min(countBounds.value.max, Math.max(countBounds.value.min, DEFAULT_ITEM_COUNT))
const itemCount = ref(initialCount)
const countText = ref(String(initialCount))
const countError = ref('')
const countRef = ref<HTMLInputElement | null>(null)

const language = ref<Locale>(isLocale(locale.value) ? locale.value : DEFAULT_LOCALE)
const isDisabled = computed(() => props.disabled || isGenerating.value)

watch(countBounds, ({ min, max }) => {
  const clamped = Math.min(max, Math.max(min, itemCount.value))
  if (clamped !== itemCount.value) {
    itemCount.value = clamped
    countText.value = String(clamped)
    countError.value = ''
  }
})

function clearStatus(): void {
  localError.value = ''
  clearError()
}

function onPromptInput(): void {
  clearStatus()
  if (promptError.value !== '' && prompt.value.trim() !== '') {
    promptError.value = ''
  }
}

function chooseAgeRange(age: AgeRange): void {
  ageRange.value = age
  clearStatus()
}

function toggleComboKind(blockKind: ComboBlockKind): void {
  clearStatus()
  comboKindsError.value = ''
  if (comboKinds.value.includes(blockKind)) {
    comboKinds.value = comboKinds.value.filter((item) => item !== blockKind)
  } else {
    comboKinds.value = [...comboKinds.value, blockKind]
  }
}

function formatCountError(error: 'range' | 'integer'): string {
  const { min, max } = countBounds.value
  return error === 'integer'
    ? t('aiForm.countInteger')
    : t('aiForm.countRange', { min, max })
}

function onCountInput(value: string): void {
  countText.value = value
  clearStatus()
  const parsed = parseIntegerInRange(value, countBounds.value.min, countBounds.value.max)
  if ('error' in parsed) {
    if (countError.value !== '') {
      countError.value = formatCountError(parsed.error)
    }
    return
  }
  countError.value = ''
  itemCount.value = parsed.value
}

function validateCount(): boolean {
  const parsed = parseIntegerInRange(countText.value, countBounds.value.min, countBounds.value.max)
  if ('error' in parsed) {
    countError.value = formatCountError(parsed.error)
    return false
  }
  countError.value = ''
  itemCount.value = parsed.value
  return true
}

async function onGenerate(): Promise<void> {
  clearStatus()
  if (isLimitReached.value) {
    localError.value = t('aiForm.limitReached')
    return
  }

  const isPromptValid = prompt.value.trim() !== ''
  promptError.value = isPromptValid ? '' : t('aiForm.promptRequired')
  const isCountValid = validateCount()

  if (!isPromptValid) {
    promptRef.value?.focus()
    return
  }
  if (!isCountValid) {
    countRef.value?.focus()
    return
  }

  if (props.runAuthorized === undefined) {
    localError.value = t('aiForm.errors.unsupportedKind')
    return
  }

  if (props.kind === COMBO_ACTIVITY && comboKinds.value.length === 0) {
    comboKindsError.value = t('aiForm.comboKindsRequired')
    return
  }

  const result = await generate(
    props.kind === COMBO_ACTIVITY
      ? {
          kind: COMBO_ACTIVITY,
          prompt: prompt.value.trim(),
          ageRange: ageRange.value,
          count: itemCount.value,
          language: language.value,
          blockKinds: comboKinds.value,
        }
      : props.kind === MISSING_LETTERS_ACTIVITY
        ? {
            kind: MISSING_LETTERS_ACTIVITY,
            prompt: prompt.value.trim(),
            ageRange: ageRange.value,
            count: itemCount.value,
            language: language.value,
            format: props.missingLettersFormat,
            answerMode: props.missingLettersAnswerMode,
          }
        : {
            kind: props.kind,
            prompt: prompt.value.trim(),
            ageRange: ageRange.value,
            count: itemCount.value,
            language: language.value,
          },
  )
  if (result === null) return

  isOpen.value = false
  emit('generated', result)
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.ai-inline-generator {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 16px;
}

.ai-inline-generator__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 2px solid rgb(var(--rgb-blue) / 0.24);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.08);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.14);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}

.ai-inline-generator__toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ai-inline-generator__spark {
  flex: none;
  width: 20px;
  height: 20px;
  fill: currentcolor;
}

.ai-inline-generator__chevron {
  flex: none;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.ai-inline-generator__chevron--open {
  transform: rotate(180deg);
}

.ai-inline-generator__panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.ai-inline-generator__replacement-note {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  line-height: 1.45;
}

.ai-inline-generator__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai-inline-generator__field-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.ai-inline-generator__label,
.ai-inline-generator__legend {
  margin: 0;
  padding: 0;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.3;
}

.ai-inline-generator__counter {
  flex: none;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ai-inline-generator__textarea {
  width: 100%;
  min-height: 104px;
  padding: 12px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  line-height: 1.45;
  resize: vertical;
  transition: border-color 0.2s ease;

  &::placeholder {
    color: var(--color-text-muted);
    opacity: 1;
  }

  &:focus {
    border-color: var(--color-blue);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.ai-inline-generator__fieldset {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.ai-inline-generator__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ai-inline-generator__option {
  position: relative;
  display: flex;
}

.ai-inline-generator__option-input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.ai-inline-generator__chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.06);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.2;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;

  @media (hover: hover) {
    .ai-inline-generator__option-input:hover:not(:checked) + & {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.12);
    }
  }

  .ai-inline-generator__option-input:checked + & {
    border-color: var(--color-blue);
    background: var(--color-white);
    color: var(--color-blue-dark);
  }

  .ai-inline-generator__option-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.ai-inline-generator__chip--multi {
  gap: 7px;
  background: var(--color-white);
  color: var(--color-text-muted);

  &::before {
    content: '';
    display: inline-grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border: 2px solid rgb(var(--rgb-blue) / 0.35);
    border-radius: 5px;
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: 1;
  }

  .ai-inline-generator__option-input:checked + & {
    border-color: var(--color-blue);
    background: var(--color-blue-action);
    color: var(--color-white);

    &::before {
      content: '✓';
      border-color: var(--color-white);
      background: var(--color-white);
      color: var(--color-blue-dark);
    }
  }
}

.ai-inline-generator__count-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ai-inline-generator__number-input {
  width: 104px;
  min-height: 46px;
  padding: 10px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.2s ease;

  &:focus {
    border-color: var(--color-blue);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.ai-inline-generator__count-hint {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
}

.ai-inline-generator__select-wrap {
  position: relative;
}

.ai-inline-generator__select {
  width: 100%;
  min-height: 46px;
  padding: 10px 42px 10px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.3;
  appearance: none;
  cursor: pointer;
  transition: border-color 0.2s ease;

  &:focus {
    border-color: var(--color-blue);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.ai-inline-generator__select-chevron {
  position: absolute;
  top: 50%;
  right: 14px;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: var(--color-blue);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
  transform: translateY(-50%);
}

.ai-inline-generator__error {
  margin: 0;
  color: var(--color-orange-dark);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.35;
}

.ai-inline-generator__submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  padding: 12px 20px;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-blue-action);
  color: var(--color-white);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  box-shadow: 0 8px 20px rgb(var(--rgb-blue) / 0.28);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: var(--color-blue-dark);
      box-shadow: 0 10px 24px rgb(var(--rgb-blue) / 0.36);
    }
  }

  &:active:not(:disabled) {
    transform: scale(0.985);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}

.ai-inline-generator__submit-arrow {
  flex: none;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ai-inline-generator__submit-busy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
}

.ai-inline-generator__submit-hint {
  font-size: var(--text-s);
  font-weight: 500;
  line-height: 1.3;
  opacity: 0.92;
}

@media (prefers-reduced-motion: reduce) {
  .ai-inline-generator__toggle,
  .ai-inline-generator__chevron,
  .ai-inline-generator__textarea,
  .ai-inline-generator__chip,
  .ai-inline-generator__number-input,
  .ai-inline-generator__select,
  .ai-inline-generator__submit {
    transition: none;
  }

  .ai-inline-generator__submit:active {
    transform: none;
  }
}
</style>
