<template>
  <div class="library-visibility">
    <label class="library-visibility__label">
      <input v-model="hidden" type="checkbox" :disabled="disabled" :aria-describedby="hintId">
      {{ t('teacher.quizEditor.settings.hideFromLibrary') }}
    </label>
    <p :id="hintId" class="library-visibility__hint">{{ t('teacher.quizEditor.settings.hideFromLibraryHint') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { useI18n } from '#imports'

defineProps<{ disabled: boolean }>()
const hidden = defineModel<boolean>({ default: false })
const hintId = useId()
const { t } = useI18n()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.library-visibility {
  grid-column: 1 / -1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.library-visibility__label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.3;
  cursor: pointer;

  input {
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--color-blue);
  }
}

.library-visibility__hint {
  margin: 6px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}
</style>
