<template>
  <details ref="root" class="folder-menu" :class="{ 'folder-menu--on-blue': onBlue }" @keydown.esc="close">
    <summary ref="trigger" class="folder-menu__trigger" :aria-label="t('teacher.folders.more', { name })">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" /></svg>
    </summary>
    <ul class="folder-menu__list">
      <li>
        <button class="folder-menu__item" type="button" @click="choose('rename')">{{ t('teacher.folders.rename') }}</button>
      </li>
      <li>
        <button class="folder-menu__item" type="button" @click="choose('delete')">{{ t('teacher.folders.delete') }}</button>
      </li>
    </ul>
  </details>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from '#imports'

withDefaults(defineProps<{
  name: string
  onBlue?: boolean
}>(), { onBlue: false })

const emit = defineEmits<{
  rename: []
  delete: []
}>()

const { t } = useI18n()
const root = useTemplateRef<HTMLDetailsElement>('root')
const trigger = useTemplateRef<HTMLElement>('trigger')

function close() {
  if (!root.value?.open) return
  root.value.open = false
  trigger.value?.focus()
}

function choose(action: 'rename' | 'delete') {
  close()
  if (action === 'rename') emit('rename')
  else emit('delete')
}
</script>

<style scoped lang="scss">
.folder-menu {
  position: relative;
  flex: none;
}

.folder-menu__trigger {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  cursor: pointer;
  list-style: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  &::-webkit-details-marker {
    display: none;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active,
  .folder-menu[open] & {
    background: rgb(var(--rgb-blue) / 0.24);
  }

  svg {
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 3;
    stroke-linecap: round;
  }
}

.folder-menu--on-blue .folder-menu__trigger {
  background: rgb(var(--rgb-white) / 0.2);
  color: var(--color-white);

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-white) / 0.3);
    }
  }

  &:active,
  .folder-menu--on-blue[open] & {
    background: rgb(var(--rgb-white) / 0.36);
  }
}

.folder-menu__list {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: var(--z-activity-menu);
  display: grid;
  min-width: 168px;
  margin: 0;
  padding: 6px;
  border-radius: var(--radius-m);
  background: var(--color-white);
  box-shadow: 0 12px 28px rgb(var(--rgb-night) / 0.18);
  list-style: none;
}

.folder-menu__item {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 0;
  border-radius: var(--radius-s);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: 500;
  text-align: start;
  cursor: pointer;

  &:hover {
    background: rgb(var(--rgb-blue) / 0.13);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .folder-menu__trigger {
    transition: none;
  }
}
</style>
