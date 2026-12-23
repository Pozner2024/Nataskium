<template>
  <form
    class="ai-activity-form"
    :aria-label="t('aiForm.ariaLabel')"
    :aria-busy="isGenerating"
    novalidate
    @submit.prevent="onSubmit"
  >
    <EditorWorkspace>
      <template #guide>
        <EditorCheatSheet :kind="activityKind">
          <template #instructions>
            <p>{{ t('aiForm.guide.setup') }}</p>
            <p>{{ t('aiForm.guide.draft') }}</p>
          </template>
        </EditorCheatSheet>
      </template>

      <template #main>
        <div class="ai-activity-form__main-card">
          <fieldset class="ai-activity-form__fieldset">
            <legend class="ai-activity-form__legend">
              {{ t('aiForm.activityTypeLabel') }}
            </legend>
            <div class="ai-activity-form__chips">
              <label
                v-for="kind in aiKinds"
                :key="kind"
                class="ai-activity-form__option"
              >
                <input
                  class="ai-activity-form__option-input"
                  type="radio"
                  name="ai-activity-kind"
                  :value="kind"
                  :checked="activityKind === kind"
                  @change="chooseActivityKind(kind)"
                >
                <span class="ai-activity-form__chip">{{ t(`gameTypes.${kind}.name`) }}</span>
              </label>
            </div>
          </fieldset>

          <fieldset v-if="activityKind === COMBO_ACTIVITY" class="ai-activity-form__fieldset">
            <legend class="ai-activity-form__legend">
              {{ t('aiForm.comboKindsLabel') }}
            </legend>
            <div class="ai-activity-form__chips">
              <label
                v-for="blockKind in COMBO_BLOCK_KINDS"
                :key="blockKind"
                class="ai-activity-form__option"
              >
                <input
                  class="ai-activity-form__option-input"
                  type="checkbox"
                  :value="blockKind"
                  :checked="comboKinds.includes(blockKind)"
                  @change="toggleComboKind(blockKind)"
                >
                <span class="ai-activity-form__chip ai-activity-form__chip--multi">{{ t(`gameTypes.${blockKind}.name`) }}</span>
              </label>
            </div>
            <p v-if="comboKindsError" class="ai-activity-form__error" role="alert">{{ comboKindsError }}</p>
          </fieldset>

          <fieldset v-if="activityKind === MISSING_LETTERS_ACTIVITY" class="ai-activity-form__fieldset">
            <legend class="ai-activity-form__legend">
              {{ t('aiForm.missingLettersFormatLabel') }}
            </legend>
            <div class="ai-activity-form__chips">
              <label
                v-for="fmt in MISSING_LETTERS_FORMATS"
                :key="fmt"
                class="ai-activity-form__option"
              >
                <input
                  class="ai-activity-form__option-input"
                  type="radio"
                  name="ai-missing-letters-format"
                  :value="fmt"
                  :checked="missingLettersFormat === fmt"
                  @change="missingLettersFormat = fmt"
                >
                <span class="ai-activity-form__chip">{{ t(`teacher.missingLettersEditor.formats.${fmt}`) }}</span>
              </label>
            </div>
          </fieldset>

          <fieldset v-if="activityKind === MISSING_LETTERS_ACTIVITY" class="ai-activity-form__fieldset">
            <legend class="ai-activity-form__legend">
              {{ t('aiForm.missingLettersAnswerModeLabel') }}
            </legend>
            <div class="ai-activity-form__chips">
              <label
                v-for="mode in MISSING_LETTERS_ANSWER_MODES"
                :key="mode"
                class="ai-activity-form__option"
              >
                <input
                  class="ai-activity-form__option-input"
                  type="radio"
                  name="ai-missing-letters-mode"
                  :value="mode"
                  :checked="missingLettersAnswerMode === mode"
                  @change="missingLettersAnswerMode = mode"
                >
                <span class="ai-activity-form__chip">{{ t(`teacher.missingLettersSettings.answerModes.${mode}`) }}</span>
              </label>
            </div>
          </fieldset>

          <div class="ai-activity-form__field">
            <div class="ai-activity-form__field-head">
              <label class="ai-activity-form__label" for="ai-form-prompt">
                {{ t('aiForm.promptLabel') }}
              </label>
              <span class="ai-activity-form__counter" aria-hidden="true">
                {{ t('aiForm.promptCounter', { count: prompt.length, max: MAX_PROMPT_LENGTH }) }}
              </span>
            </div>
            <EditorSettingsHint v-if="showCheatSheets">
              <p id="ai-form-prompt-example">{{ promptExample }}</p>
            </EditorSettingsHint>
            <textarea
              id="ai-form-prompt"
              ref="promptRef"
              v-model="prompt"
              class="ai-activity-form__textarea"
              rows="4"
              :maxlength="MAX_PROMPT_LENGTH"
              :placeholder="t('aiForm.promptPlaceholder')"
              :aria-invalid="promptError !== ''"
              :aria-describedby="promptError ? 'ai-form-prompt-error' : showCheatSheets ? 'ai-form-prompt-example' : undefined"
              @input="onPromptInput"
            />
            <p
              v-if="promptError"
              id="ai-form-prompt-error"
              class="ai-activity-form__error"
              role="alert"
            >
              {{ promptError }}
            </p>
          </div>

          <fieldset class="ai-activity-form__fieldset">
            <legend class="ai-activity-form__legend">
              {{ t('aiForm.ageLabel') }}
            </legend>
            <div class="ai-activity-form__chips">
              <label
                v-for="age in AGE_RANGES"
                :key="age"
                class="ai-activity-form__option"
              >
                <input
                  class="ai-activity-form__option-input"
                  type="radio"
                  name="ai-age-range"
                  :value="age"
                  :checked="ageRange === age"
                  @change="chooseAgeRange(age)"
                >
                <span class="ai-activity-form__chip">{{ t(`aiForm.ageOptions.${age}`) }}</span>
              </label>
            </div>
          </fieldset>

          <div class="ai-activity-form__params-row">
            <div class="ai-activity-form__field">
              <label class="ai-activity-form__label" for="ai-form-count">
                {{ t(`aiForm.countLabel.${activityKind}`) }}
              </label>
              <div class="ai-activity-form__count-row">
                <input
                  id="ai-form-count"
                  ref="countRef"
                  :value="countText"
                  class="ai-activity-form__number-input"
                  type="number"
                  inputmode="numeric"
                  :min="countBounds.min"
                  :max="countBounds.max"
                  step="1"
                  :aria-invalid="countError !== ''"
                  :aria-describedby="countError ? 'ai-form-count-hint ai-form-count-error' : 'ai-form-count-hint'"
                  @input="onCountInput(($event.target as HTMLInputElement).value)"
                  @change="validateCount"
                >
                <span id="ai-form-count-hint" class="ai-activity-form__count-hint">
                  {{ t('aiForm.countHint', { min: countBounds.min, max: countBounds.max }) }}
                </span>
              </div>
              <p
                v-if="countError"
                id="ai-form-count-error"
                class="ai-activity-form__error"
                role="alert"
              >
                {{ countError }}
              </p>
            </div>

            <div class="ai-activity-form__field">
              <label class="ai-activity-form__label" for="ai-form-language">
                {{ t('aiForm.languageLabel') }}
              </label>
              <div class="ai-activity-form__select-wrap">
                <select
                  id="ai-form-language"
                  v-model="language"
                  class="ai-activity-form__select"
                  @change="clearStatus"
                >
                  <option
                    v-for="code in SUPPORTED_LOCALES"
                    :key="code"
                    :value="code"
                  >
                    {{ LOCALE_LABELS[code] }}
                  </option>
                </select>
                <svg class="ai-activity-form__chevron" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </template>

      <template #settings>
        <div class="ai-activity-form__aside-settings">
          <LibraryVisibilityCheckbox v-model="hiddenFromLibrary" :disabled="isGenerating" />
          <fieldset class="ai-activity-form__fieldset" :aria-describedby="showCheatSheets ? 'ai-form-style-hint' : undefined">
            <legend class="ai-activity-form__legend">
              {{ t('teacher.quizEditor.settings.visualStyle') }}
            </legend>
            <EditorSettingsHint v-if="showCheatSheets">
              <p id="ai-form-style-hint">{{ t('teacher.quizEditor.settings.visualStyleHint') }}</p>
            </EditorSettingsHint>
            <div class="ai-activity-form__styles">
              <label
                v-for="style in styles"
                :key="style.key"
                class="ai-activity-form__option"
              >
                <input
                  class="ai-activity-form__option-input"
                  type="radio"
                  name="ai-intro-theme"
                  :value="style.key"
                  :checked="introTheme === style.key"
                  @change="chooseStyle(style.key)"
                >
                <span class="ai-activity-form__style-card">
                  <IntroThemePreview :tone="style.tone" :theme-key="style.key" />
                  <span class="ai-activity-form__style-name">{{ t(style.nameKey) }}</span>
                </span>
              </label>
            </div>
          </fieldset>

          <div class="ai-activity-form__advanced">
            <EditorSettingsHint v-if="showCheatSheets">
              <p v-if="hasGradingAndAnswers">{{ t('teacher.editorCheatSheet.defaults.results') }}</p>
              <p>{{ t('teacher.editorCheatSheet.defaults.timer') }}</p>
            </EditorSettingsHint>
            <button
              type="button"
              class="ai-activity-form__advanced-toggle"
              :aria-expanded="isAdvancedOpen"
              aria-controls="ai-form-advanced"
              @click="isAdvancedOpen = !isAdvancedOpen"
            >
              <span>{{ t('aiForm.advancedToggle') }}</span>
              <svg
                class="ai-activity-form__advanced-chevron"
                :class="{ 'ai-activity-form__advanced-chevron--open': isAdvancedOpen }"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            <div
              v-if="isAdvancedOpen"
              id="ai-form-advanced"
              class="ai-activity-form__advanced-body"
            >
              <div v-if="hasGradingAndAnswers" class="ai-activity-form__setting">
                <label class="ai-activity-form__switch-label" for="ai-form-show-answers">
                  {{ t('teacher.quizEditor.settings.showAnswers') }}
                </label>
                <input
                  id="ai-form-show-answers"
                  class="ai-activity-form__switch"
                  type="checkbox"
                  role="switch"
                  :checked="showAnswers"
                  aria-describedby="ai-form-show-answers-hint"
                  @change="onShowAnswersChange"
                >
                <p id="ai-form-show-answers-hint" class="ai-activity-form__hint">
                  {{ t('teacher.quizEditor.settings.showAnswersHint') }}
                </p>
              </div>

              <div v-if="hasGradingAndAnswers" class="ai-activity-form__setting">
                <label class="ai-activity-form__switch-label" for="ai-form-grading">
                  {{ t('teacher.quizEditor.settings.grading') }}
                </label>
                <input
                  id="ai-form-grading"
                  class="ai-activity-form__switch"
                  type="checkbox"
                  role="switch"
                  :checked="isGradingOpen"
                  aria-describedby="ai-form-grading-hint"
                  @change="toggleGrading"
                >
                <p id="ai-form-grading-hint" class="ai-activity-form__hint">
                  {{ t('teacher.quizEditor.settings.gradingHint') }}
                </p>

                <fieldset v-if="isGradingOpen" class="ai-activity-form__scales">
                  <legend class="ai-activity-form__sub-legend">
                    {{ t('teacher.quizEditor.settings.scale') }}
                  </legend>
                  <label
                    v-for="scale in GRADING_SCALE_TYPES"
                    :key="scale"
                    class="ai-activity-form__option"
                  >
                    <input
                      class="ai-activity-form__option-input"
                      type="radio"
                      name="ai-grading-scale"
                      :value="scale"
                      :checked="gradingScale === scale"
                      @change="chooseScale(scale)"
                    >
                    <span class="ai-activity-form__scale-name">
                      {{ t(`teacher.gradingScales.${scale}`) }}
                    </span>
                  </label>
                </fieldset>

                <table v-if="gradingScale" class="ai-activity-form__thresholds">
                  <caption class="ai-activity-form__caption">
                    {{ t('teacher.quizEditor.settings.thresholds') }}
                  </caption>
                  <tbody>
                    <tr v-for="threshold in thresholds" :key="threshold.label">
                      <th scope="row">{{ threshold.label }}</th>
                      <td>{{ t('teacher.quizEditor.settings.from', { percent: threshold.minPercent }) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="ai-activity-form__setting ai-activity-form__setting--stack">
                <fieldset class="ai-activity-form__timer-modes" aria-describedby="ai-form-timer-hint">
                  <legend class="ai-activity-form__legend">
                    {{ t('teacher.quizEditor.settings.timer.title') }}
                  </legend>
                  <EditorSettingsHint v-if="showCheatSheets">
                    <p>
                      {{ t(`teacher.editorCheatSheet.timerWithoutLimit.${activityKind}`) }}
                      {{ t('teacher.editorCheatSheet.timerModes') }}
                    </p>
                  </EditorSettingsHint>
                  <div class="ai-activity-form__timer-grid">
                    <label
                      v-for="mode in TIMER_MODES"
                      :key="mode"
                      class="ai-activity-form__option ai-activity-form__option--grow"
                    >
                      <input
                        class="ai-activity-form__option-input"
                        type="radio"
                        name="ai-timer-mode"
                        :value="mode"
                        :checked="timer.mode === mode"
                        @change="chooseTimerMode(mode)"
                      >
                      <span class="ai-activity-form__scale-name">
                        {{ t(`teacher.quizEditor.settings.timer.${mode}`) }}
                      </span>
                    </label>
                  </div>
                </fieldset>
                <p id="ai-form-timer-hint" class="ai-activity-form__hint">
                  {{ t(`teacher.quizEditor.settings.timer.${timer.mode}Hint`) }}
                </p>

                <div v-if="timer.mode === 'limit'" class="ai-activity-form__minutes">
                  <label class="ai-activity-form__minutes-label" for="ai-form-time-limit">
                    {{ t('teacher.quizEditor.settings.timer.minutes') }}
                  </label>
                  <input
                    id="ai-form-time-limit"
                    ref="minutesRef"
                    :value="minutesText"
                    class="ai-activity-form__minutes-input"
                    type="number"
                    inputmode="numeric"
                    :min="MIN_TIME_LIMIT_MINUTES"
                    :max="MAX_TIME_LIMIT_MINUTES"
                    step="1"
                    :aria-invalid="minutesError !== ''"
                    :aria-describedby="minutesError ? 'ai-form-timer-hint ai-form-time-limit-error' : 'ai-form-timer-hint'"
                    @input="onMinutesInput(($event.target as HTMLInputElement).value)"
                    @change="validateMinutes"
                  >
                  <p
                    v-if="minutesError"
                    id="ai-form-time-limit-error"
                    class="ai-activity-form__error"
                    role="alert"
                  >
                    {{ minutesError }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <template #actions>
        <div class="ai-activity-form__footer">
          <button type="submit" class="ai-activity-form__submit" :disabled="isGenerating" :aria-busy="isGenerating">
            <span v-if="isGenerating" class="ai-activity-form__submit-busy" role="status">
              <span>{{ t('aiForm.generating') }}</span>
              <span class="ai-activity-form__submit-hint">{{ t('aiForm.generatingHint') }}</span>
            </span>
            <template v-else>
              <span>{{ t('aiForm.submit') }}</span>
              <svg class="ai-activity-form__submit-arrow" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12h15M13 6l6 6-6 6" />
              </svg>
            </template>
          </button>

          <p v-if="errorMessage" class="ai-activity-form__error" role="alert">
            {{ errorMessage }}
          </p>
        </div>
      </template>
    </EditorWorkspace>
  </form>
</template>

<script setup lang="ts">
import { GRADING_SCALES, GRADING_SCALE_TYPES, type GradingScaleType } from '@nataskium/shared/grading'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, isLocale, type Locale } from '@nataskium/shared/locales'
import {
  ACTIVITY_KINDS,
  COMBO_ACTIVITY,
  COMBO_BLOCK_KINDS,
  DEFAULT_TIME_LIMIT_SECONDS,
  INTRO_THEME_KEYS,
  MAX_TIME_LIMIT_SECONDS,
  MIN_TIME_LIMIT_SECONDS,
  MISSING_LETTERS_ACTIVITY,
  MISSING_LETTERS_ANSWER_MODES,
  MISSING_LETTERS_FORMATS,
  TIMER_MODES,
  type AiGenerateInput,
  type ComboBlockKind,
  type IntroThemeKey,
  type MissingLettersAnswerMode,
  type MissingLettersFormat,
  type QuizTimer,
} from '@nataskium/shared/schemas'
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { useEditorCheatSheets } from '@/shared'
import { EditorCheatSheet, EditorSettingsHint, EditorWorkspace, LibraryVisibilityCheckbox } from '@/shared/editor'
import {
  AGE_RANGES,
  COUNT_BOUNDS,
  DEFAULT_ITEM_COUNT,
  LOCALE_LABELS,
  MAX_PROMPT_LENGTH,
  parseIntegerInRange,
  type AgeRange,
} from './constants'
import type { AiAuthorizedRunner, AiFormGeneratedPayload } from './types'
import { useAiGenerate } from './useAiGenerate'

const props = defineProps<{
  runAuthorized: AiAuthorizedRunner
}>()

const emit = defineEmits<{
  generated: [payload: AiFormGeneratedPayload]
}>()

const DEFAULT_INTRO_THEME: IntroThemeKey = 'nataskium-night'
const SECONDS_PER_MINUTE = 60
const MIN_TIME_LIMIT_MINUTES = MIN_TIME_LIMIT_SECONDS / SECONDS_PER_MINUTE
const MAX_TIME_LIMIT_MINUTES = MAX_TIME_LIMIT_SECONDS / SECONDS_PER_MINUTE

const { t, locale } = useI18n()
const { visible: showCheatSheets } = useEditorCheatSheets()

const aiKinds = ACTIVITY_KINDS.filter((kind) => kind !== 'puzzle')
const activityKind = ref<AiGenerateInput['kind']>('quiz')
const comboKinds = ref<ComboBlockKind[]>([...COMBO_BLOCK_KINDS])
const comboKindsError = ref('')
const missingLettersFormat = ref<MissingLettersFormat>('words')
const missingLettersAnswerMode = ref<MissingLettersAnswerMode>('choices')
const promptExample = computed(() => {
  const kind = activityKind.value
  const key = kind === MISSING_LETTERS_ACTIVITY ? `${kind}.${missingLettersFormat.value}` : kind
  return t('aiForm.guide.example', {
    topic: t(`aiForm.guide.topics.${key}`),
    prompt: t(`aiForm.guide.examples.${key}`),
  })
})
const prompt = ref('')
const promptError = ref('')
const promptRef = ref<HTMLTextAreaElement | null>(null)

const ageRange = ref<AgeRange>('other')
const countBounds = computed(() => COUNT_BOUNDS[activityKind.value])
const itemCount = ref(DEFAULT_ITEM_COUNT)
const countText = ref(String(DEFAULT_ITEM_COUNT))
const countError = ref('')
const countRef = ref<HTMLInputElement | null>(null)

const language = ref<Locale>(isLocale(locale.value) ? locale.value : DEFAULT_LOCALE)
const introTheme = ref<IntroThemeKey>(DEFAULT_INTRO_THEME)
const hiddenFromLibrary = ref(false)
const styles = INTRO_THEME_KEYS.map((key) => findTheme(key))

const isAdvancedOpen = ref(false)
const hasGradingAndAnswers = computed(() => activityKind.value !== 'flippairs' && activityKind.value !== 'rankorder')
const showAnswers = ref(true)
const isGradingOpen = ref(false)
const gradingScale = ref<GradingScaleType | null>(null)
const thresholds = computed(() => (gradingScale.value ? GRADING_SCALES[gradingScale.value] : []))

const timer = ref<QuizTimer>({ mode: 'none' })
const minutesText = ref(String(DEFAULT_TIME_LIMIT_SECONDS / SECONDS_PER_MINUTE))
const minutesError = ref('')
const minutesRef = ref<HTMLInputElement | null>(null)

const { isGenerating, errorMessage, clearError, generate } = useAiGenerate(props.runAuthorized)

function clearStatus(): void {
  clearError()
}

function chooseActivityKind(kind: AiGenerateInput['kind']): void {
  activityKind.value = kind
  clearStatus()
  countError.value = ''
  comboKindsError.value = ''
  const { min, max } = COUNT_BOUNDS[kind]
  const clamped = Math.min(max, Math.max(min, itemCount.value))
  itemCount.value = clamped
  countText.value = String(clamped)
}

function toggleComboKind(kind: ComboBlockKind): void {
  clearStatus()
  comboKindsError.value = ''
  if (comboKinds.value.includes(kind)) {
    comboKinds.value = comboKinds.value.filter((item) => item !== kind)
  } else {
    comboKinds.value = [...comboKinds.value, kind]
  }
}

function chooseAgeRange(age: AgeRange): void {
  ageRange.value = age
  clearStatus()
}

function onPromptInput(): void {
  clearStatus()
  if (promptError.value !== '' && prompt.value.trim() !== '') {
    promptError.value = ''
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

function chooseStyle(theme: IntroThemeKey): void {
  introTheme.value = theme
  clearStatus()
}

function onShowAnswersChange(event: Event): void {
  showAnswers.value = (event.target as HTMLInputElement).checked
  clearStatus()
}

function toggleGrading(event: Event): void {
  isGradingOpen.value = (event.target as HTMLInputElement).checked
  clearStatus()
  if (!isGradingOpen.value) {
    gradingScale.value = null
  }
}

function chooseScale(scale: GradingScaleType): void {
  gradingScale.value = scale
  clearStatus()
}

function formatMinutesError(error: 'range' | 'integer'): string {
  return error === 'integer'
    ? t('teacher.quizEditor.settings.timer.minutesInteger')
    : t('teacher.quizEditor.settings.timer.minutesRange', { min: MIN_TIME_LIMIT_MINUTES, max: MAX_TIME_LIMIT_MINUTES })
}

function chooseTimerMode(mode: QuizTimer['mode']): void {
  clearStatus()
  minutesError.value = ''
  if (mode === 'limit') {
    timer.value = { mode: 'limit', seconds: DEFAULT_TIME_LIMIT_SECONDS }
    minutesText.value = String(DEFAULT_TIME_LIMIT_SECONDS / SECONDS_PER_MINUTE)
    return
  }
  timer.value = { mode }
}

function onMinutesInput(value: string): void {
  minutesText.value = value
  clearStatus()
  const parsed = parseIntegerInRange(value, MIN_TIME_LIMIT_MINUTES, MAX_TIME_LIMIT_MINUTES)
  if ('error' in parsed) {
    if (minutesError.value !== '') {
      minutesError.value = formatMinutesError(parsed.error)
    }
    return
  }
  minutesError.value = ''
  timer.value = { mode: 'limit', seconds: parsed.value * SECONDS_PER_MINUTE }
}

function validateMinutes(): boolean {
  if (timer.value.mode !== 'limit') {
    minutesError.value = ''
    return true
  }
  const parsed = parseIntegerInRange(minutesText.value, MIN_TIME_LIMIT_MINUTES, MAX_TIME_LIMIT_MINUTES)
  if ('error' in parsed) {
    minutesError.value = formatMinutesError(parsed.error)
    return false
  }
  minutesError.value = ''
  timer.value = { mode: 'limit', seconds: parsed.value * SECONDS_PER_MINUTE }
  return true
}

async function onSubmit(): Promise<void> {
  clearStatus()

  const isPromptValid = prompt.value.trim() !== ''
  promptError.value = isPromptValid ? '' : t('aiForm.promptRequired')
  const isComboKindsValid = activityKind.value !== COMBO_ACTIVITY || comboKinds.value.length > 0
  comboKindsError.value = isComboKindsValid ? '' : t('aiForm.comboKindsRequired')
  const isCountValid = validateCount()
  const isMinutesValid = validateMinutes()

  if (!isComboKindsValid) return
  if (!isPromptValid) {
    promptRef.value?.focus()
    return
  }
  if (!isCountValid) {
    countRef.value?.focus()
    return
  }
  if (!isMinutesValid) {
    if (!isAdvancedOpen.value) {
      isAdvancedOpen.value = true
      await nextTick()
    }
    minutesRef.value?.focus()
    return
  }

  const snapshotSettings = {
    ...(hiddenFromLibrary.value ? { hiddenFromLibrary: true } : {}),
    showAnswers: hasGradingAndAnswers.value ? showAnswers.value : false,
    gradingScale: hasGradingAndAnswers.value ? gradingScale.value : null,
    timer: { ...timer.value },
    introTheme: introTheme.value,
  }

  const result = await generate(
    activityKind.value === COMBO_ACTIVITY
      ? {
          kind: COMBO_ACTIVITY,
          prompt: prompt.value.trim(),
          ageRange: ageRange.value,
          count: itemCount.value,
          language: language.value,
          blockKinds: comboKinds.value,
        }
      : activityKind.value === MISSING_LETTERS_ACTIVITY
        ? {
            kind: MISSING_LETTERS_ACTIVITY,
            prompt: prompt.value.trim(),
            ageRange: ageRange.value,
            count: itemCount.value,
            language: language.value,
            format: missingLettersFormat.value,
            answerMode: missingLettersAnswerMode.value,
          }
        : {
            kind: activityKind.value,
            prompt: prompt.value.trim(),
            ageRange: ageRange.value,
            count: itemCount.value,
            language: language.value,
          },
  )
  if (result === null) return

  emit('generated', {
    result,
    settings: snapshotSettings,
  })
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

$switch-knob: 26px;

.ai-activity-form {
  width: 100%;
}

.ai-activity-form__main-card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    gap: 22px;
    padding: 24px 28px;
  }
}

.ai-activity-form__params-row {
  display: flex;
  flex-direction: column;
  gap: 20px;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
  }
}

.ai-activity-form__aside-settings {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include desktop {
    padding: 16px 18px 20px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
}

.ai-activity-form__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai-activity-form__field-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.ai-activity-form__label,
.ai-activity-form__legend {
  margin: 0;
  padding: 0;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.3;
}

.ai-activity-form__counter {
  flex: none;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ai-activity-form__textarea {
  width: 100%;
  min-height: 124px;
  padding: 12px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  // 16px — меньше, и iOS Safari при фокусе увеличивает страницу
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

.ai-activity-form__fieldset {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.ai-activity-form__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ai-activity-form__option {
  position: relative;
  display: flex;
}

.ai-activity-form__option--grow {
  flex: 1 1 auto;
}

.ai-activity-form__option-input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.ai-activity-form__chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 16px;
  border: 2px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-blue) / 0.06);
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.2;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;

  @media (hover: hover) {
    .ai-activity-form__option-input:hover:not(:checked) + & {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.12);
    }
  }

  .ai-activity-form__option-input:checked + & {
    border-color: var(--color-blue);
    background: var(--color-white);
    color: var(--color-blue-dark);
  }

  .ai-activity-form__option-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.ai-activity-form__chip--multi {
  gap: 8px;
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

  .ai-activity-form__option-input:checked + & {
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

.ai-activity-form__count-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ai-activity-form__number-input {
  width: 108px;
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

.ai-activity-form__count-hint {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
}

.ai-activity-form__select-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.ai-activity-form__select {
  width: 100%;
  min-height: 48px;
  padding: 10px 44px 10px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-m);
  appearance: none;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.2s ease;

  &:focus {
    border-color: var(--color-blue);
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

.ai-activity-form__chevron {
  position: absolute;
  right: 14px;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: var(--color-text-muted);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
  transition: stroke 0.15s ease;

  .ai-activity-form__select:focus + & {
    stroke: var(--color-blue);
  }

  @media (hover: hover) {
    .ai-activity-form__select:hover + & {
      stroke: var(--color-blue-dark);
    }
  }
}

.ai-activity-form__styles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;

  @include tablet {
    grid-template-columns: repeat(auto-fill, 150px);
  }

  @include desktop {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.ai-activity-form__style-card {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-m);
  background: var(--color-white);
  transition: border-color 0.2s ease;

  @media (hover: hover) {
    .ai-activity-form__option-input:hover:not(:checked) + & {
      border-color: var(--color-blue);
    }
  }

  .ai-activity-form__option-input:checked + & {
    border-color: var(--color-blue);
    box-shadow: inset 0 0 0 2px var(--color-blue);
  }

  .ai-activity-form__option-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.ai-activity-form__style-name {
  color: var(--color-blue-dark);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.2;
  text-align: center;

  .ai-activity-form__option-input:checked + .ai-activity-form__style-card & {
    color: var(--color-text);
  }
}

.ai-activity-form__hint {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.ai-activity-form__advanced {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ai-activity-form__advanced-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.2);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.05);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  text-align: start;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      border-color: rgb(var(--rgb-blue) / 0.35);
      background: rgb(var(--rgb-blue) / 0.09);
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

.ai-activity-form__advanced-chevron {
  flex: none;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.ai-activity-form__advanced-chevron--open {
  transform: rotate(180deg);
}

.ai-activity-form__advanced-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.14);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.03);
}

.ai-activity-form__setting {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px 12px;

  & + & {
    padding-top: 16px;
    border-top: 1px solid rgb(var(--rgb-blue) / 0.14);
  }
}

.ai-activity-form__setting--stack {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.ai-activity-form__switch-label {
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.3;
  cursor: pointer;
}

// Прозрачная рамка расширяет цель касания до 44px; дорожку и бегунок рисует фон внутри неё
.ai-activity-form__switch {
  width: 64px;
  height: 44px;
  margin: 0 -6px 0 0;
  border: 6px solid transparent;
  border-radius: var(--radius-pill);
  background:
    radial-gradient(circle, var(--color-white) 0 calc($switch-knob / 2 - 1px), transparent calc($switch-knob / 2))
      left 3px center / #{$switch-knob} #{$switch-knob} no-repeat,
    var(--color-text-muted);
  background-clip: padding-box;
  cursor: pointer;
  appearance: none;
  transition:
    background-color 0.2s ease,
    background-position 0.2s ease;

  &:checked {
    background-color: var(--color-green-dark);
    background-position:
      right 3px center,
      0 0;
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

.ai-activity-form__scales {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
  margin: 10px 0 0;
  padding: 0;
  border: 0;
}

.ai-activity-form__sub-legend {
  margin-bottom: 8px;
  padding: 0;
  font-size: var(--text-m);
  font-weight: 500;
}

.ai-activity-form__scale-name {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  padding: 6px 8px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  overflow-wrap: break-word;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;

  @media (hover: hover) {
    .ai-activity-form__option-input:hover:not(:checked) + & {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.06);
    }
  }

  .ai-activity-form__option-input:checked + & {
    border-color: var(--color-blue);
    background: var(--color-blue-action);
    color: var(--color-white);
  }

  .ai-activity-form__option-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.ai-activity-form__thresholds {
  grid-column: 1 / -1;
  width: 100%;
  margin-top: 10px;
  border-collapse: collapse;
  font-size: var(--text-s);

  th,
  td {
    padding: 6px 10px;
    border-top: 1px solid rgb(var(--rgb-blue) / 0.13);
  }

  th {
    width: 50%;
    font-family: var(--font-display);
    font-weight: 700;
    text-align: start;
  }

  td {
    color: var(--color-text-muted);
    text-align: end;
  }

  tr:nth-child(odd) {
    background: rgb(var(--rgb-blue) / 0.05);
  }
}

.ai-activity-form__caption {
  padding-bottom: 6px;
  font-size: var(--text-s);
  font-weight: 500;
  text-align: start;
}

.ai-activity-form__timer-modes {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.ai-activity-form__timer-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ai-activity-form__minutes {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  margin-top: 4px;
}

.ai-activity-form__minutes-label {
  font-size: var(--text-m);
  font-weight: 500;
}

.ai-activity-form__minutes-input {
  width: 120px;
  min-height: 48px;
  padding: 10px 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.45);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-l);
  font-weight: 700;

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.ai-activity-form__error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 1.4;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    margin-top: 1px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-size: var(--text-s);
    font-weight: 700;
    line-height: 1;
  }
}

.ai-activity-form__footer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 4px;
}

.ai-activity-form__submit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 52px;
  padding: 12px 20px;
  border: 0;
  border-radius: var(--radius-pill);
  background:
    linear-gradient(180deg, rgb(var(--rgb-white) / 0.16), transparent 35%),
    var(--color-blue-action);
  box-shadow: 0 10px 24px rgb(var(--rgb-blue) / 0.34);
  color: var(--color-white);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;

  @include tablet {
    align-self: flex-start;
    width: auto;
    min-width: 240px;
    padding-inline: 28px;
  }

  @include desktop {
    align-self: stretch;
    width: 100%;
    min-width: 0;
  }

  @media (hover: hover) {
    &:hover:not(:disabled) {
      box-shadow: 0 14px 28px rgb(var(--rgb-blue) / 0.44);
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

.ai-activity-form__submit-arrow {
  flex: none;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .ai-activity-form__submit:hover:not(:disabled) & {
      transform: translateX(4px);
    }
  }
}

.ai-activity-form__submit-busy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
}

.ai-activity-form__submit-hint {
  font-size: var(--text-s);
  font-weight: 500;
  line-height: 1.3;
  opacity: 0.92;
}

@media (prefers-reduced-motion: reduce) {
  .ai-activity-form__textarea,
  .ai-activity-form__chip,
  .ai-activity-form__number-input,
  .ai-activity-form__select,
  .ai-activity-form__chevron,
  .ai-activity-form__style-card,
  .ai-activity-form__advanced-toggle,
  .ai-activity-form__advanced-chevron,
  .ai-activity-form__switch,
  .ai-activity-form__scale-name,
  .ai-activity-form__submit,
  .ai-activity-form__submit-arrow {
    transition: none;
  }

  .ai-activity-form__submit:active {
    transform: none;
  }
}
</style>
