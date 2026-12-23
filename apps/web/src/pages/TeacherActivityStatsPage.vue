<template>
  <div class="teacher-activity-stats-page">
    <NuxtLink class="teacher-activity-stats-page__back" :to="localePath(TEACHER_PATHS.activities)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      <span>{{ t('teacher.sidebar.activities') }}</span>
    </NuxtLink>
    <ActivityStats :activity-id="activityId" />
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import { useI18n, useLocalePath, useSeoMeta } from '#imports'
import { TEACHER_PATHS } from '@/shared'
import { ActivityStats } from '@/widgets/activity-stats'

defineProps<{
  activityId: string
}>()

const { t } = useI18n()
const localePath = useLocalePath()

useSeoMeta({ title: () => t('teacher.stats.metaTitle'), robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.teacher-activity-stats-page {
  display: flex;
  flex-direction: column;
  gap: 14px;

  @include tablet {
    gap: 18px;
  }

  @include desktop {
    gap: 20px;
    padding-top: 12px;
  }
}

.teacher-activity-stats-page__back {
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
  .teacher-activity-stats-page__back {
    transition: none;
  }
}
</style>
