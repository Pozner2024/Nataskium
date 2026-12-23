<template>
  <div v-if="groups.length > 0" class="group-select" :class="{ 'group-select--plain': plain }">
    <label class="group-select__label" for="quiz-group">{{ t('teacher.quizEditor.settings.group') }}</label>
    <div class="group-select__control">
      <select
        id="quiz-group"
        class="group-select__input"
        :value="modelValue"
        :disabled="disabled"
        :aria-invalid="invalid"
        :aria-describedby="invalid ? 'quiz-group-error' : undefined"
        @change="emit('change', ($event.target as HTMLSelectElement).value)"
      >
        <option v-if="modelValue === ''" value="" disabled>{{ t('teacher.quizEditor.settings.groupPlaceholder') }}</option>
        <option v-for="group in groups" :key="group.slug" :value="group.slug">{{ group.name }}</option>
      </select>
      <svg class="group-select__chevron" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </div>
  </div>
  <div v-else-if="modelValue === '' && isFailed" class="group-select" :class="{ 'group-select--plain': plain }">
    <p class="group-select__error" role="alert">{{ t('teacher.quizEditor.settings.groupLoadFailed') }}</p>
    <button class="group-select__retry" type="button" @click="load">{{ t('teacher.activities.retry') }}</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from '#imports'
import { useLibraryGroups } from '@/entities/library'

withDefaults(
  defineProps<{
    modelValue: string
    disabled: boolean
    invalid?: boolean
    plain?: boolean
  }>(),
  { invalid: false, plain: false },
)

const emit = defineEmits<{
  change: [slug: string]
}>()

const { t } = useI18n()
// Список не загрузился — у сохранённого задания поле не показываем (остаётся прежняя группа),
// у нового показываем ошибку с повтором: без раздела его не сохранить
const { groups, isFailed, load } = useLibraryGroups()

onMounted(load)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.group-select {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 16px;
  border-radius: var(--radius-l);
  @include card-surface;
}

.group-select--plain {
  @include tablet {
    gap: 8px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;

    .group-select__label {
      font-size: var(--text-m);
    }

    .group-select__input {
      min-height: 52px;
      border-color: rgb(var(--rgb-blue) / 0.35);
    }
  }
}

.group-select__label {
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
}

.group-select__error {
  color: var(--color-orange-dark);
  font-weight: 500;
  font-size: var(--text-s);
  line-height: 1.3;
}

.group-select__retry {
  align-self: flex-start;
  min-height: 44px;
  padding: 0 16px;
  border: 2px solid var(--color-blue);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.group-select__control {
  position: relative;
  display: flex;
  align-items: center;
}

.group-select__input {
  width: 100%;
  min-height: 48px;
  padding: 10px 44px 10px 14px;
  border: 2px solid var(--color-text-muted);
  border-radius: var(--radius-m);
  appearance: none;
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  // 16px — меньше, и iOS Safari при фокусе увеличивает страницу
  font-size: var(--text-m);
  cursor: pointer;

  &:focus {
    border-color: var(--color-blue);
  }

  &:disabled {
    cursor: progress;
    opacity: 0.6;
  }
}

.group-select__chevron {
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

  .group-select__input:focus + & {
    stroke: var(--color-blue);
  }

  @media (hover: hover) {
    .group-select__input:hover:not(:disabled) + & {
      stroke: var(--color-blue-dark);
    }
  }

  .group-select__input:disabled + & {
    opacity: 0.6;
  }
}
</style>
