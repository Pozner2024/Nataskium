<template>
  <div class="editor-top-bar">
    <NuxtLink class="editor-top-bar__back" :to="localePath(TEACHER_PATHS.activities)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      <span>{{ t('teacher.sidebar.activities') }}</span>
    </NuxtLink>
    <span v-if="typeLabel" class="editor-top-bar__type">{{ typeLabel }}</span>
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { TEACHER_PATHS } from '../config'

defineProps<{
  typeLabel?: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()
</script>

<style scoped lang="scss">
.editor-top-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
}

.editor-top-bar__back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 14px 6px 10px;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.09);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.25;
  text-decoration: none;
  transition: background-color 0.15s ease;

  svg {
    flex: none;
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.15);
    }
  }
}

.editor-top-bar__type {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.25;

  &::before {
    content: '';
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-orange);
  }
}

@media (prefers-reduced-motion: reduce) {
  .editor-top-bar__back {
    transition: none;
  }
}
</style>
