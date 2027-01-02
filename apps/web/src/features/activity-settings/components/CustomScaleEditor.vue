<template>
  <div class="custom-scale-editor">
    <p class="custom-scale-editor__hint">{{ t('teacher.customScale.hint') }}</p>
    <ul class="custom-scale-editor__list">
      <li v-for="(step, index) in steps" :key="index" class="custom-scale-editor__row">
        <label class="custom-scale-editor__field">
          <span class="custom-scale-editor__label">{{ t('teacher.customScale.gradeLabel') }}</span>
          <input
            :value="step.label"
            class="custom-scale-editor__input"
            type="text"
            :maxlength="CUSTOM_SCALE_LABEL_MAX_LENGTH"
            :placeholder="t('teacher.customScale.gradePlaceholder')"
            :disabled="disabled"
            :aria-invalid="isLabelInvalid(index)"
            :aria-describedby="isLabelInvalid(index) ? ERROR_ID : undefined"
            @input="updateLabel(index, ($event.target as HTMLInputElement).value)"
          >
        </label>
        <label class="custom-scale-editor__field custom-scale-editor__field--percent">
          <span class="custom-scale-editor__label">{{ t('teacher.customScale.fromPercent') }}</span>
          <input
            :value="step.minPercent"
            class="custom-scale-editor__input custom-scale-editor__input--percent"
            type="number"
            inputmode="numeric"
            min="0"
            max="100"
            step="1"
            :disabled="disabled || isBottomRow(index)"
            :aria-invalid="isPercentInvalid(index)"
            :aria-describedby="isPercentInvalid(index) ? ERROR_ID : undefined"
            @input="updatePercent(index, ($event.target as HTMLInputElement).value)"
          >
        </label>
        <button
          class="custom-scale-editor__remove"
          type="button"
          :disabled="disabled || steps.length <= MIN_CUSTOM_SCALE_STEPS || isBottomRow(index)"
          :aria-label="t('teacher.customScale.removeStep')"
          @click="removeStep(index)"
        >
          ×
        </button>
      </li>
    </ul>

    <button
      class="custom-scale-editor__add"
      type="button"
      :disabled="disabled || steps.length >= MAX_CUSTOM_SCALE_STEPS"
      @click="addStep"
    >
      {{ t('teacher.customScale.addStep') }}
    </button>

    <p v-if="errorMessage" :id="ERROR_ID" class="custom-scale-editor__error" role="alert">{{ errorMessage }}</p>
  </div>
</template>

<script setup lang="ts">
import {
  CUSTOM_SCALE_LABEL_MAX_LENGTH,
  MAX_CUSTOM_SCALE_STEPS,
  MIN_CUSTOM_SCALE_STEPS,
  type GradeThreshold,
} from '@nataskium/shared/grading'
import { customGradingScaleSchema } from '@nataskium/shared/schemas'
import { computed, ref } from 'vue'
import { useI18n } from '#imports'

const ERROR_ID = 'custom-scale-error'

const props = defineProps<{
  steps: readonly GradeThreshold[]
  disabled: boolean
}>()

const emit = defineEmits<{
  update: [steps: GradeThreshold[]]
}>()

const { t } = useI18n()
const errorMessage = ref('')
const invalidPaths = computed(() => {
  if (errorMessage.value === '') return new Set<string>()
  const parsed = customGradingScaleSchema.safeParse(props.steps)
  return new Set(parsed.error?.issues.map((issue) => issue.path.join('.')))
})

function isBottomRow(index: number): boolean {
  return index === props.steps.length - 1
}

function isLabelInvalid(index: number): boolean {
  return invalidPaths.value.has(`${index}.label`)
}

// Схема указывает только на второй из одинаковых процентов, а он бывает в заблокированной нижней строке
function isPercentInvalid(index: number): boolean {
  if (isBottomRow(index)) return false
  const percent = props.steps[index]?.minPercent
  return props.steps.some((step, i) => step.minPercent === percent && invalidPaths.value.has(`${i}.minPercent`))
}

function updateLabel(index: number, label: string): void {
  const next = props.steps.map((step, i) => (i === index ? { ...step, label } : { ...step }))
  emit('update', next)
  if (errorMessage.value !== '') validate(next)
}

function updatePercent(index: number, raw: string): void {
  const parsed = raw.trim() === '' ? 0 : Math.max(0, Math.min(100, Math.trunc(Number(raw) || 0)))
  const next = props.steps.map((step, i) => (i === index ? { ...step, minPercent: parsed } : { ...step }))
  emit('update', next)
  if (errorMessage.value !== '') validate(next)
}

function addStep(): void {
  if (props.steps.length >= MAX_CUSTOM_SCALE_STEPS) return
  const insertAt = Math.max(0, props.steps.length - 1)
  const prevPercent = props.steps[insertAt - 1]?.minPercent ?? 60
  const suggested = Math.max(1, Math.min(99, prevPercent - 10))
  const next = [
    ...props.steps.slice(0, insertAt),
    { minPercent: suggested, label: '' },
    ...props.steps.slice(insertAt),
  ]
  emit('update', next)
}

function removeStep(index: number): void {
  if (props.steps.length <= MIN_CUSTOM_SCALE_STEPS || isBottomRow(index)) return
  const next = props.steps.filter((_, i) => i !== index)
  emit('update', next)
  if (errorMessage.value !== '') validate(next)
}

function validate(target: readonly GradeThreshold[] = props.steps): boolean {
  const parsed = customGradingScaleSchema.safeParse(target)
  if (parsed.success) {
    errorMessage.value = ''
    return true
  }
  const first = parsed.error.issues[0]?.message ?? ''
  if (first.startsWith('Duplicate threshold')) errorMessage.value = t('teacher.customScale.errors.duplicatePercent')
  else if (first.startsWith('Threshold for 0%')) errorMessage.value = t('teacher.customScale.errors.zeroRequired')
  else errorMessage.value = t('teacher.customScale.errors.invalid')
  return false
}

defineExpose({ validate })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.custom-scale-editor {
  display: flex;
  grid-column: 1 / -1;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.custom-scale-editor__hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.custom-scale-editor__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.custom-scale-editor__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px 44px;
  align-items: end;
  gap: 8px;
}

.custom-scale-editor__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.custom-scale-editor__label {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
}

.custom-scale-editor__input {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }

  &:disabled {
    background: rgb(var(--rgb-blue) / 0.06);
    opacity: 0.75;
  }
}

.custom-scale-editor__input--percent {
  text-align: center;
}

.custom-scale-editor__remove {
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

.custom-scale-editor__add {
  @include editor-add-button-small;

  align-self: flex-start;
}

.custom-scale-editor__error {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
  font-size: var(--text-s);
  font-weight: 600;
}
</style>
