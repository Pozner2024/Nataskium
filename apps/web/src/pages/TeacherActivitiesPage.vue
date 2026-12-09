<template>
  <div class="teacher-activities-page">
    <h1 class="teacher-activities-page__title">{{ t('teacher.activities.title') }}</h1>
    <ManageActivities />
  </div>
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { ManageActivities } from '@/widgets/my-activities'

const { t } = useI18n()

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

.teacher-activities-page__title {
  @include section-title;
}
</style>
