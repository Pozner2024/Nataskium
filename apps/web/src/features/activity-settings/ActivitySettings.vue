<template>
  <div class="activity-settings" :class="{ 'activity-settings--compact': compact }">
    <div class="activity-settings__row">
      <LibraryVisibilityCheckbox
        :model-value="settings.hiddenFromLibrary"
        :disabled="disabled"
        @update:model-value="emit('update', { hiddenFromLibrary: $event })"
      />
    </div>

    <EditorSettingsHint v-if="showCheatSheets && hasGradingAndAnswers" class="activity-settings__cheat-sheet activity-settings__cheat-sheet--defaults">
      <p v-if="kind === 'quiz'">{{ t('teacher.editorCheatSheet.defaults.quiz') }}</p>
      <p v-else>
        {{ t('teacher.editorCheatSheet.defaults.results') }}
        <template v-if="supportsShuffleQuestions"> {{ t(`teacher.editorCheatSheet.defaults.${orderItemKey}`) }} </template>
      </p>
      <p>{{ t('teacher.editorCheatSheet.defaults.timer') }}</p>
      <p>{{ t('teacher.editorCheatSheet.defaults.theme') }}</p>
    </EditorSettingsHint>

    <div v-if="hasGradingAndAnswers" class="activity-settings__row">
      <label class="activity-settings__switch-label" for="quiz-show-answers">
        {{ t('teacher.quizEditor.settings.showAnswers') }}
      </label>
      <input
        id="quiz-show-answers"
        class="activity-settings__switch"
        type="checkbox"
        role="switch"
        :checked="settings.showAnswers"
        :disabled="disabled"
        aria-describedby="quiz-show-answers-hint"
        @change="setShowAnswers"
      >
      <p id="quiz-show-answers-hint" class="activity-settings__hint">{{ t(hintKeys.showAnswers) }}</p>
    </div>

    <div v-if="supportsShuffleQuestions" class="activity-settings__row">
      <label class="activity-settings__switch-label" for="quiz-shuffle-questions">
        {{ t(`teacher.quizEditor.settings.shuffleOrder.${orderItemKey}`) }}
      </label>
      <input
        id="quiz-shuffle-questions"
        class="activity-settings__switch"
        type="checkbox"
        role="switch"
        :checked="Boolean(settings.shuffleQuestions)"
        :disabled="disabled"
        aria-describedby="quiz-shuffle-questions-hint"
        @change="setShuffleQuestions"
      >
      <p id="quiz-shuffle-questions-hint" class="activity-settings__hint">{{ t('teacher.quizEditor.settings.shuffleQuestionsHint') }}</p>
    </div>

    <div v-if="hasGradingAndAnswers" class="activity-settings__row">
      <label class="activity-settings__switch-label" for="quiz-grading">{{ t('teacher.quizEditor.settings.grading') }}</label>
      <input
        id="quiz-grading"
        class="activity-settings__switch"
        type="checkbox"
        role="switch"
        :checked="isGradingOpen"
        :disabled="disabled"
        aria-describedby="quiz-grading-hint"
        @change="toggleGrading"
      >
      <p id="quiz-grading-hint" class="activity-settings__hint">{{ t(hintKeys.grading) }}</p>

      <fieldset v-if="isGradingOpen" class="activity-settings__scales">
        <legend class="activity-settings__legend">{{ t('teacher.quizEditor.settings.scale') }}</legend>
        <label
          v-for="scale in availableScales"
          :key="scale"
          class="activity-settings__scale"
          :class="{ 'activity-settings__scale--full': scale === CUSTOM_GRADING_SCALE }"
        >
          <input
            class="activity-settings__scale-input"
            type="radio"
            name="quiz-scale"
            :value="scale"
            :checked="settings.gradingScale === scale"
            :disabled="disabled"
            @change="chooseScale(scale)"
          >
          <span class="activity-settings__scale-name">{{
            scale === CUSTOM_GRADING_SCALE ? t('teacher.quizEditor.settings.customScaleAction') : t(`teacher.gradingScales.${scale}`)
          }}</span>
        </label>
      </fieldset>

      <CustomScaleEditor
        v-if="settings.gradingScale === CUSTOM_GRADING_SCALE"
        ref="customScale"
        :steps="customSteps"
        :disabled="disabled"
        @update="updateCustomScale"
      />

      <div v-else-if="settings.gradingScale" class="activity-settings__thresholds-wrap">
        <p v-if="thresholdsExample" class="activity-settings__thresholds-note">{{ thresholdsExample }}</p>
        <table class="activity-settings__thresholds">
          <caption class="activity-settings__caption">{{ t('teacher.quizEditor.settings.thresholds') }}</caption>
          <tbody>
            <!-- Оценка в строке, а не в столбце: десять столбцов 10-балльной шкалы не помещаются на телефоне -->
            <tr v-for="threshold in thresholds" :key="threshold.label">
              <th scope="row">{{ formatGradeLabel(threshold.label, t) }}</th>
              <td>{{ formatThresholdCondition(threshold) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="activity-settings__row">
      <fieldset class="activity-settings__scales activity-settings__scales--timer" :aria-describedby="timerHintId">
        <legend class="activity-settings__legend activity-settings__legend--title">{{ t('teacher.quizEditor.settings.timer.title') }}</legend>
        <EditorSettingsHint v-if="showCheatSheets" class="activity-settings__cheat-sheet">
          <p>{{ t(`teacher.editorCheatSheet.timerWithoutLimit.${kind}`) }}
            {{ t(kind === 'puzzle' ? 'teacher.editorCheatSheet.puzzleTimerModes' : 'teacher.editorCheatSheet.timerModes') }}</p>
        </EditorSettingsHint>
        <label v-for="mode in TIMER_MODES" :key="mode" class="activity-settings__scale">
          <input
            class="activity-settings__scale-input"
            type="radio"
            name="quiz-timer"
            :value="mode"
            :checked="settings.timer.mode === mode"
            :disabled="disabled"
            @change="chooseTimerMode(mode)"
          >
          <span class="activity-settings__scale-name">{{ t(`teacher.quizEditor.settings.timer.${mode}`) }}</span>
        </label>
      </fieldset>
      <p :id="timerHintId" class="activity-settings__hint">{{ t(timerHintKey) }}</p>

      <div v-if="settings.timer.mode === 'limit'" class="activity-settings__minutes">
        <label class="activity-settings__minutes-label" for="quiz-time-limit">{{ t('teacher.quizEditor.settings.timer.minutes') }}</label>
        <input
          id="quiz-time-limit"
          :value="minutesText"
          class="activity-settings__minutes-input"
          type="number"
          inputmode="numeric"
          :min="MIN_TIME_LIMIT_MINUTES"
          :max="MAX_TIME_LIMIT_MINUTES"
          step="1"
          :disabled="disabled"
          :aria-invalid="minutesError !== ''"
          :aria-describedby="minutesError ? `${timerHintId} quiz-time-limit-error` : timerHintId"
          @input="onMinutesInput(($event.target as HTMLInputElement).value)"
          @change="validate"
        >
        <p v-if="minutesError" id="quiz-time-limit-error" class="activity-settings__error" role="alert">{{ minutesError }}</p>
      </div>
    </div>

    <div class="activity-settings__row">
      <fieldset class="activity-settings__styles" :aria-describedby="showCheatSheets ? 'quiz-style-hint' : undefined">
        <legend class="activity-settings__legend activity-settings__legend--title">{{ t('teacher.quizEditor.settings.visualStyle') }}</legend>
        <EditorSettingsHint v-if="showCheatSheets" class="activity-settings__cheat-sheet">
          <p id="quiz-style-hint">{{ t('teacher.quizEditor.settings.visualStyleHint') }}</p>
        </EditorSettingsHint>
        <label v-for="style in styles" :key="style.key" class="activity-settings__style">
          <input
            class="activity-settings__scale-input"
            type="radio"
            name="quiz-style"
            :value="style.key"
            :checked="settings.introTheme === style.key"
            :disabled="disabled"
            @change="chooseStyle(style.key)"
          >
          <span class="activity-settings__style-card">
            <IntroThemePreview :tone="style.tone" :theme-key="style.key" :selected="settings.introTheme === style.key" />
            <span class="activity-settings__style-name">{{ t(style.nameKey) }}</span>
          </span>
        </label>
      </fieldset>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ALL_GRADING_SCALE_TYPES,
  CUSTOM_GRADING_SCALE,
  DEFAULT_CUSTOM_SCALE,
  GRADING_SCALES,
  type GradeThreshold,
  type GradingScaleValue,
} from '@nataskium/shared/grading'
import {
  DEFAULT_TIME_LIMIT_SECONDS,
  MAX_TIME_LIMIT_SECONDS,
  MIN_TIME_LIMIT_SECONDS,
  INTRO_THEME_KEYS,
  TIMER_MODES,
  type ActivityKind,
  type IntroThemeKey,
  type QuizTimer,
} from '@nataskium/shared/schemas'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from '#imports'
import { IntroThemePreview, findTheme } from '@/entities/intro-theme'
import { formatGradeLabel, useEditorCheatSheets } from '@/shared'
import { EditorSettingsHint, LibraryVisibilityCheckbox } from '@/shared/editor'
import CustomScaleEditor from './components/CustomScaleEditor.vue'
import type { ActivitySettingsValue } from './types'

const SECONDS_PER_MINUTE = 60
const MIN_TIME_LIMIT_MINUTES = MIN_TIME_LIMIT_SECONDS / SECONDS_PER_MINUTE
const MAX_TIME_LIMIT_MINUTES = MAX_TIME_LIMIT_SECONDS / SECONDS_PER_MINUTE
const timerHintId = 'quiz-timer-hint'

type MinutesParse = { seconds: number } | { error: 'range' | 'integer' }

// Единственное место перевода минут формы в секунды схемы
function minutesToSeconds(text: string): MinutesParse {
  const minutes = text.trim() === '' ? Number.NaN : Number(text)
  if (!Number.isFinite(minutes)) return { error: 'range' }
  if (!Number.isInteger(minutes)) return { error: 'integer' }
  if (minutes < MIN_TIME_LIMIT_MINUTES || minutes > MAX_TIME_LIMIT_MINUTES) return { error: 'range' }
  return { seconds: minutes * SECONDS_PER_MINUTE }
}

function secondsToMinutes(seconds: number): string {
  return String(seconds / SECONDS_PER_MINUTE)
}

const props = withDefaults(
  defineProps<{
    settings: ActivitySettingsValue
    disabled: boolean
    // Подсказки зависят от типа: у викторины проверка после каждого ответа, у сопоставления — одна в конце
    kind?: ActivityKind
    compact?: boolean
    showShuffle?: boolean
  }>(),
  { kind: 'quiz', compact: false, showShuffle: true },
)

const emit = defineEmits<{
  update: [patch: Partial<ActivitySettingsValue>]
}>()

const { t } = useI18n()
const { visible: showCheatSheets } = useEditorCheatSheets()

const HINT_KEYS: Partial<Record<ActivityKind, { showAnswers: string; grading: string }>> = {
  matching: { showAnswers: 'teacher.matchingSettings.showAnswersHint', grading: 'teacher.matchingSettings.gradingHint' },
  truefalse: { showAnswers: 'teacher.trueFalseSettings.showAnswersHint', grading: 'teacher.trueFalseSettings.gradingHint' },
  fillblanks: { showAnswers: 'teacher.fillBlanksSettings.showAnswersHint', grading: 'teacher.fillBlanksSettings.gradingHint' },
  groupsort: { showAnswers: 'teacher.groupSortSettings.showAnswersHint', grading: 'teacher.groupSortSettings.gradingHint' },
  anagram: { showAnswers: 'teacher.anagramSettings.showAnswersHint', grading: 'teacher.anagramSettings.gradingHint' },
  crossword: { showAnswers: 'teacher.crosswordSettings.showAnswersHint', grading: 'teacher.crosswordSettings.gradingHint' },
  wordsearch: { showAnswers: 'teacher.wordSearchSettings.showAnswersHint', grading: 'teacher.wordSearchSettings.gradingHint' },
  shortanswer: { showAnswers: 'teacher.shortAnswerSettings.showAnswersHint', grading: 'teacher.shortAnswerSettings.gradingHint' },
  missingletters: {
    showAnswers: 'teacher.missingLettersSettings.showAnswersHint',
    grading: 'teacher.missingLettersSettings.gradingHint',
  },
  rankorder: { showAnswers: 'teacher.rankOrderSettings.showAnswersHint', grading: 'teacher.rankOrderSettings.gradingHint' },
  combo: { showAnswers: 'teacher.comboSettings.showAnswersHint', grading: 'teacher.comboSettings.gradingHint' },
}

const hintKeys = computed(
  () => HINT_KEYS[props.kind] ?? { showAnswers: 'teacher.quizEditor.settings.showAnswersHint', grading: 'teacher.quizEditor.settings.gradingHint' },
)
const SHUFFLE_SUPPORTED_KINDS: ReadonlySet<ActivityKind> = new Set(['quiz', 'truefalse', 'anagram', 'shortanswer', 'missingletters', 'combo'])

const hasGradingAndAnswers = computed(() => props.kind !== 'flippairs' && props.kind !== 'puzzle')
const timerHintKey = computed(() => {
  const mode = props.settings.timer.mode
  if (props.kind === 'puzzle' && mode !== 'none') return `teacher.puzzleEditor.${mode}Hint`
  return `teacher.quizEditor.settings.timer.${mode}Hint`
})
const supportsShuffleQuestions = computed(() => props.showShuffle && SHUFFLE_SUPPORTED_KINDS.has(props.kind))
const orderItemKey = computed(() => {
  if (props.kind === 'truefalse') return 'statements'
  if (props.kind === 'anagram' || props.kind === 'missingletters') return 'words'
  if (props.kind === 'combo') return 'blocks'
  return 'questions'
})
const availableScales = ALL_GRADING_SCALE_TYPES
const thresholds = computed(() => {
  const scale = props.settings.gradingScale
  if (!scale || scale === CUSTOM_GRADING_SCALE) return []
  return GRADING_SCALES[scale]
})
const thresholdsExample = computed(() => {
  if (!props.settings.gradingScale || props.settings.gradingScale === CUSTOM_GRADING_SCALE || props.settings.gradingScale === 'passfail') {
    return ''
  }
  const top = thresholds.value[0]
  if (!top) return ''
  return t('teacher.quizEditor.settings.thresholdsExample', { grade: top.label, percent: top.minPercent })
})
const customSteps = computed<readonly GradeThreshold[]>(() =>
  props.settings.customGradingScale && props.settings.customGradingScale.length > 0
    ? props.settings.customGradingScale
    : DEFAULT_CUSTOM_SCALE,
)
const customScaleRef = useTemplateRef<{ validate: () => boolean }>('customScale')
// Включить оценку без шкалы нельзя: переключатель только открывает выбор, в задании шкала появляется с выбором
const isGradingOpen = ref(props.settings.gradingScale !== null)
// С другой шкалой сервер строки своей не принимает: помним их здесь, чтобы вернуть при повторном выборе
let lastCustomSteps: GradeThreshold[] = DEFAULT_CUSTOM_SCALE.map((step) => ({ ...step }))
const styles = INTRO_THEME_KEYS.map((key) => findTheme(key))
const minutesText = ref('')
const minutesError = ref('')

function formatThresholdCondition(threshold: GradeThreshold): string {
  if (props.settings.gradingScale === 'passfail') {
    const passPercent = GRADING_SCALES.passfail[0]?.minPercent ?? threshold.minPercent
    return threshold.label === 'pass'
      ? t('teacher.quizEditor.settings.passCondition', { percent: passPercent })
      : t('teacher.quizEditor.settings.failCondition', { percent: passPercent })
  }
  return t('teacher.quizEditor.settings.from', { percent: threshold.minPercent })
}

function formatMinutesError(error: 'range' | 'integer'): string {
  return error === 'integer'
    ? t('teacher.quizEditor.settings.timer.minutesInteger')
    : t('teacher.quizEditor.settings.timer.minutesRange', { min: MIN_TIME_LIMIT_MINUTES, max: MAX_TIME_LIMIT_MINUTES })
}

function setShowAnswers(event: Event): void {
  emit('update', { showAnswers: (event.target as HTMLInputElement).checked })
}

function setShuffleQuestions(event: Event): void {
  emit('update', { shuffleQuestions: (event.target as HTMLInputElement).checked })
}

function toggleGrading(event: Event): void {
  isGradingOpen.value = (event.target as HTMLInputElement).checked
  if (isGradingOpen.value || props.settings.gradingScale === null) return
  rememberCustomSteps()
  emit('update', { gradingScale: null, customGradingScale: null })
}

function rememberCustomSteps(): void {
  if (props.settings.gradingScale !== CUSTOM_GRADING_SCALE) return
  lastCustomSteps = customSteps.value.map((step) => ({ ...step }))
}

function chooseScale(scale: GradingScaleValue): void {
  if (scale === CUSTOM_GRADING_SCALE) {
    const initial =
      props.settings.customGradingScale && props.settings.customGradingScale.length > 0
        ? props.settings.customGradingScale
        : lastCustomSteps.map((step) => ({ ...step }))
    emit('update', { gradingScale: CUSTOM_GRADING_SCALE, customGradingScale: initial })
    return
  }
  rememberCustomSteps()
  emit('update', { gradingScale: scale, customGradingScale: null })
}

function updateCustomScale(steps: GradeThreshold[]): void {
  emit('update', { customGradingScale: steps })
}

watch(
  () => props.settings.gradingScale,
  (scale) => {
    isGradingOpen.value = scale !== null
  },
)

watch(
  () => props.settings.timer,
  (timer) => {
    minutesError.value = ''
    if (timer.mode !== 'limit') return
    const parsed = minutesToSeconds(minutesText.value)
    if (!('seconds' in parsed) || parsed.seconds !== timer.seconds) {
      minutesText.value = secondsToMinutes(timer.seconds)
    }
  },
  { immediate: true },
)

function chooseTimerMode(mode: QuizTimer['mode']): void {
  if (props.settings.timer.mode === mode) return
  emit('update', { timer: mode === 'limit' ? { mode, seconds: DEFAULT_TIME_LIMIT_SECONDS } : { mode } })
}

function chooseStyle(introTheme: IntroThemeKey): void {
  if (props.settings.introTheme === introTheme) return
  emit('update', { introTheme })
}

function onMinutesInput(value: string): void {
  minutesText.value = value
  const parsed = minutesToSeconds(value)
  if ('error' in parsed) {
    if (minutesError.value !== '') minutesError.value = formatMinutesError(parsed.error)
    return
  }
  minutesError.value = ''
  if (props.settings.timer.mode === 'limit' && props.settings.timer.seconds === parsed.seconds) return
  emit('update', { timer: { mode: 'limit', seconds: parsed.seconds } })
}

function validate(): boolean {
  const isCustomValid =
    props.settings.gradingScale === CUSTOM_GRADING_SCALE ? (customScaleRef.value?.validate() ?? true) : true
  if (props.settings.timer.mode !== 'limit') {
    minutesError.value = ''
    return isCustomValid
  }
  const parsed = minutesToSeconds(minutesText.value)
  if ('error' in parsed) {
    minutesError.value = formatMinutesError(parsed.error)
    return false
  }
  minutesError.value = ''
  if (props.settings.timer.seconds !== parsed.seconds) {
    emit('update', { timer: { mode: 'limit', seconds: parsed.seconds } })
  }
  return isCustomValid
}

defineExpose({ validate })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

$switch-knob: 26px;

.activity-settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.activity-settings--compact {
  @include desktop {
    gap: 0;

    .activity-settings__row {
      padding: 14px 18px;
      border: 0;
      border-bottom: 1px solid rgb(var(--rgb-blue) / 0.12);
      border-radius: 0;
      background: transparent;
      box-shadow: none;

      &:last-child {
        border-bottom: 0;
        padding-bottom: 18px;
      }
    }

    .activity-settings__switch-label,
    .activity-settings__legend--title {
      font-size: var(--text-m);
    }

    .activity-settings__scales {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .activity-settings__styles {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
}

.activity-settings__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px 12px;
  padding: 18px 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.activity-settings__switch-label {
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
  cursor: pointer;
}

// Прозрачная рамка расширяет цель касания до 44px; дорожку и бегунок рисует фон внутри неё
.activity-settings__switch {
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

  &:disabled {
    cursor: progress;
    opacity: 0.6;
  }
}

.activity-settings__hint {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.activity-settings__scales {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
  margin: 10px 0 0;
  padding: 0;
  border: 0;

  @include tablet {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.activity-settings__legend {
  margin-bottom: 8px;
  padding: 0;
  font-size: var(--text-m);
  font-weight: 500;
}

.activity-settings__scale {
  position: relative;
  display: flex;
}

.activity-settings__scale--full {
  grid-column: 1 / -1;
}

// Радиокнопка остаётся в разметке ради клавиатуры и скринридера, а видна только подпись-сегмент
.activity-settings__scale-input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;

  &:disabled {
    cursor: progress;
  }
}

.activity-settings__scale-name {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 6px 4px;
  border: 2px solid rgb(var(--rgb-blue) / 0.3);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  // break-word, а не anywhere: слово переносится целиком, рвётся только если не влезает в строку вовсе
  overflow-wrap: break-word;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;

  @media (hover: hover) {
    .activity-settings__scale-input:hover:not(:checked, :disabled) + & {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.06);
    }
  }

  .activity-settings__scale-input:checked + & {
    border-color: var(--color-blue);
    background: var(--color-blue-action);
    color: var(--color-white);
  }

  .activity-settings__scale-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  .activity-settings__scale-input:disabled + & {
    opacity: 0.6;
  }
}

.activity-settings__cheat-sheet {
  grid-column: 1 / -1;
  flex: 0 0 100%;
}

.activity-settings__cheat-sheet--defaults {
  flex: 0 0 auto;

  p + p {
    margin-top: 6px;
  }

  @include desktop {
    margin: 8px 18px 4px;
  }
}

// Подписи режимов длиннее названий шкал: плитки растут по слову и при нехватке места уходят на новую строку
.activity-settings__scales--timer {
  display: flex;
  flex-wrap: wrap;
  margin-top: 0;

  .activity-settings__scale {
    flex: 1 1 auto;
  }
}

.activity-settings__legend--title {
  margin-bottom: 10px;
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
}

.activity-settings__minutes {
  display: flex;
  grid-column: 1 / -1;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  margin-top: 8px;
}

.activity-settings__minutes-label {
  font-size: var(--text-m);
  font-weight: 500;
}

.activity-settings__minutes-input {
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

  &:disabled {
    opacity: 0.6;
  }
}

.activity-settings__thresholds-wrap {
  grid-column: 1 / -1;
  margin-top: 12px;
}

.activity-settings__thresholds-note {
  margin: 0 0 8px;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.45;
}

.activity-settings__thresholds {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-m);

  th,
  td {
    padding: 7px 12px;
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

.activity-settings__caption {
  padding-bottom: 6px;
  font-size: var(--text-m);
  font-weight: 500;
  text-align: start;
}

// Текст ошибки тёмный, знак оранжевый: оранжево-тёмный текст на белом дал бы 3.6:1
.activity-settings__error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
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

.activity-settings__styles {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 14px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;

  // Плитки как под проигрывателем
  @include tablet {
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  }
}

.activity-settings__style {
  position: relative;
  display: flex;
}

.activity-settings__style-card {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-self: flex-start;
  gap: 8px;
  min-width: 0;
  border-radius: var(--radius-s);

  @media (hover: hover) {
    .activity-settings__scale-input:hover:not(:checked, :disabled) + & {
      --preview-ring: 0 0 0 2px var(--color-blue);
    }
  }

  // Снаружи кольца выбранного стиля: оно выступает на 6px
  .activity-settings__scale-input:focus-visible + & {
    outline: 3px solid var(--focus-color);
    outline-offset: 8px;
  }

  .activity-settings__scale-input:disabled + & {
    opacity: 0.6;
  }
}

.activity-settings__style-name {
  overflow-wrap: anywhere;
  hyphens: auto;
  hyphenate-limit-chars: 14;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .activity-settings__switch,
  .activity-settings__scale-name {
    transition: none;
  }
}
</style>
