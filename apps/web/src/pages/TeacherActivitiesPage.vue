<template>
  <div class="teacher-activities-page">
    <ManageActivities>
      <template #header="{ trashEvents, isTrashActive }">
        <div class="teacher-activities-page__head">
          <h1 class="teacher-activities-page__title">{{ t('teacher.activities.title') }}</h1>
          <NuxtLink
            class="teacher-activities-page__trash"
            :class="{ 'teacher-activities-page__trash--drop-target': isTrashActive }"
            :to="localePath(TEACHER_PATHS.trash)"
            v-on="trashEvents"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
            </svg>
            <span>{{ t('teacher.trash.title') }}</span>
          </NuxtLink>
        </div>
      </template>
    </ManageActivities>
  </div>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import { useI18n, useLocalePath, useSeoMeta } from '#imports'
import { ManageActivities } from '@/widgets/my-activities'
import { TEACHER_PATHS } from '@/shared'

const { t } = useI18n()
const localePath = useLocalePath()

useSeoMeta({ title: () => t('teacher.activities.title'), robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-activities-page {
  @include container;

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

.teacher-activities-page__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.teacher-activities-page__title {
  @include section-title;
}

.teacher-activities-page__trash {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 14px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 600;
  text-decoration: none;
  transition: background-color 0.2s ease, color 0.2s ease;

  > * {
    pointer-events: none;
  }

  svg {
    flex: none;
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.08);
      color: var(--color-blue-dark);
    }
  }

  &--drop-target,
  &--drop-target:hover {
    border-color: var(--color-white);
    outline: 2px solid var(--color-red);
    background: var(--color-red);
    color: var(--color-white);
  }
}

@media (prefers-reduced-motion: reduce) {
  .teacher-activities-page__trash {
    transition: none;
  }
}
</style>
