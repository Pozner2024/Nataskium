<template>
  <dialog ref="dialog" class="app-dialog" :aria-labelledby="titleId" @cancel.prevent="close" @click="onBackdropClick">
    <div class="app-dialog__panel">
      <div class="app-dialog__header">
        <h2 :id="titleId" class="app-dialog__title">{{ title }}</h2>
        <button
          v-if="closeLabel"
          class="app-dialog__close"
          type="button"
          :aria-label="closeLabel"
          @click="close"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <slot />
      <div v-if="$slots.actions" class="app-dialog__actions">
        <slot name="actions" />
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, useId, useTemplateRef, watch } from 'vue'

defineProps<{
  title: string
  closeLabel?: string
}>()

const isOpen = defineModel<boolean>('open', { default: false })

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()

function close() {
  isOpen.value = false
}

// Клик по затемнению попадает в сам <dialog>: панель занимает его целиком, поэтому её клики сюда не доходят
function onBackdropClick(event: MouseEvent) {
  if (event.target === dialog.value) close()
}

// showModal, а не атрибут open: только так страница за диалогом становится inert, а Esc закрывает его
function sync(open: boolean) {
  if (!dialog.value) return
  if (typeof dialog.value.showModal === 'function') {
    if (open && !dialog.value.open) dialog.value.showModal()
    if (!open && dialog.value.open) dialog.value.close()
    return
  }
  if (open) dialog.value.setAttribute('open', '')
  else dialog.value.removeAttribute('open')
}

watch(isOpen, sync)
onMounted(() => sync(isOpen.value))
</script>

<style scoped lang="scss">
:global(html:has(.app-dialog[open])),
:global(body:has(.app-dialog[open])) {
  overflow: hidden;
  overscroll-behavior: none;
}

.app-dialog {
  width: min(var(--dialog-width, 400px), calc(100% - 2 * var(--gutter)));
  max-height: calc(100% - 2 * var(--gutter));
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: auto;
  padding: 0;
  border: 0;
  border-radius: var(--radius-xl);
  background: var(--color-white);
  color: var(--color-text);
  box-shadow: 0 18px 40px rgb(var(--rgb-night) / 0.24);

  &::backdrop {
    background: rgb(var(--rgb-night) / 0.45);
  }

  &[open] {
    animation: app-dialog-in 0.2s ease;
  }

  @media (prefers-reduced-motion: reduce) {
    &[open] {
      animation: none;
    }
  }
}

.app-dialog__panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 20px 20px;
}

.app-dialog__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.app-dialog__title {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1.3;
}

.app-dialog__close {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin: -4px -6px 0 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease, color 0.15s ease;

  // Зона нажатия 44px при кружке 36px
  &::before {
    content: '';
    position: absolute;
    inset: -4px;
  }

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-text) / 0.08);
      color: var(--color-text);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

.app-dialog__actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}

@keyframes app-dialog-in {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}
</style>
