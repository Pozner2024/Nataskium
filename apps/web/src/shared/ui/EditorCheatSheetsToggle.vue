<template>
  <label class="editor-cheat-sheets-toggle">
    <input
      type="checkbox"
      :checked="visible"
      :aria-describedby="describedBy"
      @change="setVisible(($event.target as HTMLInputElement).checked)"
    >
    <span>{{ t('teacher.create.showCheatSheets') }}</span>
  </label>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import { useEditorCheatSheets } from '../lib/useEditorCheatSheets'

defineProps<{ describedBy?: string }>()
const { t } = useI18n()
const { visible, setVisible } = useEditorCheatSheets()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.editor-cheat-sheets-toggle {
  display: flex;
  align-items: center;
  gap: 9px;
  width: fit-content;
  min-height: 44px;
  font-size: var(--text-m);
  font-weight: 650;
  overflow-wrap: anywhere;
  cursor: pointer;

  input {
    flex-shrink: 0;
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--color-blue);
  }
}
</style>
