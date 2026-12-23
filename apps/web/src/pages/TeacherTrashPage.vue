<template>
  <div class="teacher-trash-page">
    <NuxtLink class="teacher-trash-page__back" :to="localePath(TEACHER_PATHS.activities)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      <span>{{ t('teacher.sidebar.activities') }}</span>
    </NuxtLink>
    <h1 class="teacher-trash-page__title">{{ t('teacher.trash.title') }}</h1>
    <TrashActivities />
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import { useI18n, useLocalePath, useSeoMeta } from '#imports'
import { TrashActivities } from '@/widgets/trash-activities'
import { TEACHER_PATHS } from '@/shared'

const { t } = useI18n()
const localePath = useLocalePath()

useSeoMeta({ title: () => t('teacher.trash.metaTitle'), robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-trash-page {
  display: flex;
  flex-direction: column;
  gap: 16px;

  @include tablet {
    gap: 20px;
  }

  @include desktop {
    padding-top: 12px;
    gap: 24px;
  }
}

.teacher-trash-page__title {
  @include section-title;
}

.teacher-trash-page__back {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 4px;
  min-height: 36px;
  padding: 6px 12px 6px 8px;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.08);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 600;
  text-decoration: none;
  transition: background-color 0.15s ease;

  svg {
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
      background: rgb(var(--rgb-blue) / 0.14);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .teacher-trash-page__back {
    transition: none;
  }
}
</style>
