<template>
  <div class="editor-settings-hint">
    <strong>{{ t('teacher.editorCheatSheet.label') }}</strong>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'

const { t } = useI18n()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.editor-settings-hint {
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid rgb(var(--rgb-blue) / 0.2);
  border-left: 2px solid rgb(var(--rgb-orange) / 0.65);
  border-radius: 4px 10px 10px 4px;
  background-color: var(--color-white);
  background-image:
    linear-gradient(to right, rgb(var(--rgb-blue) / 0.08) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(var(--rgb-blue) / 0.08) 1px, transparent 1px);
  background-size: 16px 16px;
  color: var(--color-text);

  strong {
    color: var(--color-blue-dark);
    font-size: var(--text-xs);
  }

  :slotted(p) {
    margin: 3px 0 0;
    font-size: var(--text-s);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
}
</style>
