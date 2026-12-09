<template>
  <div class="teacher-create-page">
    <h1 class="teacher-create-page__title">{{ t('teacher.create.title') }}</h1>
    <CreateModeSwitch mode="manual" />
    <ActivityTypePicker @select="select" />
  </div>
</template>

<script setup lang="ts">
import { navigateTo, useI18n, useLocalePath, useSeoMeta } from '#imports'
import type { ActivityType } from '@/entities/activity'
import { CreateModeSwitch } from '@/features/ai-activity-form'
import { newActivityPath } from '@nataskium/shared/routes'
import { ActivityTypePicker } from '@/widgets/activity-type-picker'

const { t } = useI18n()
const localePath = useLocalePath()

useSeoMeta({ title: () => t('teacher.create.title'), robots: 'noindex, nofollow' })

async function select(type: ActivityType) {
  await navigateTo(localePath(newActivityPath(type)))
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-create-page {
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

.teacher-create-page__title {
  @include section-title;
}
</style>
