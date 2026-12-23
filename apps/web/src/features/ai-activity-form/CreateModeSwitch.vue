<template>
  <nav class="create-mode-switch" :aria-label="t('aiForm.modeSwitchLabel')">
    <NuxtLink
      class="create-mode-switch__tab"
      :class="mode === 'manual' ? 'create-mode-switch__tab--active' : 'create-mode-switch__tab--inactive'"
      :to="localePath(TEACHER_PATHS.create)"
      :aria-current="mode === 'manual' ? 'page' : undefined"
    >
      {{ t('aiForm.modeManual') }}
    </NuxtLink>

    <NuxtLink
      class="create-mode-switch__tab"
      :class="mode === 'ai' ? 'create-mode-switch__tab--active' : 'create-mode-switch__tab--inactive'"
      :to="localePath(TEACHER_PATHS.ai)"
      :aria-current="mode === 'ai' ? 'page' : undefined"
    >
      {{ t('aiForm.modeAi') }}
    </NuxtLink>
  </nav>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { TEACHER_PATHS } from '@/shared'

defineProps<{
  mode: 'manual' | 'ai'
}>()

const { t } = useI18n()
const localePath = useLocalePath()
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.create-mode-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  width: 100%;
  padding: 5px;
  border: 1px solid rgb(var(--rgb-blue) / 0.14);
  border-radius: var(--radius-l);
  background: rgb(var(--rgb-blue) / 0.08);

  @include tablet {
    max-width: 440px;
  }
}

.create-mode-switch__tab {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 12px;
  border: 2px solid transparent;
  border-radius: var(--radius-m);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;

  @include tablet {
    font-size: var(--text-m);
  }

  &:active {
    transform: scale(0.985);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:active {
      transform: none;
    }
  }
}

.create-mode-switch__tab--active {
  border-color: var(--color-blue);
  background: var(--color-white);
  color: var(--color-text);
  box-shadow: 0 4px 12px rgb(var(--rgb-blue) / 0.14);
}

.create-mode-switch__tab--inactive {
  background: transparent;
  color: var(--color-text-muted);

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-white) / 0.72);
      color: var(--color-text);
    }
  }
}
</style>
