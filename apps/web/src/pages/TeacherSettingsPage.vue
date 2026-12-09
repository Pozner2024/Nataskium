<template>
  <div class="teacher-settings-page">
    <h1 class="teacher-settings-page__title">{{ t('teacher.settings.title') }}</h1>
    <TeacherSettings />
  </div>
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { TeacherSettings } from '@/widgets/teacher-settings'

const { t } = useI18n()

useSeoMeta({ title: () => t('teacher.settings.title'), robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-settings-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;

  @include tablet {
    max-width: 960px;
    margin-inline: auto;
    gap: 24px;
  }

  @include desktop {
    padding-top: 12px;
    gap: 28px;
  }
}

.teacher-settings-page__title {
  @include section-title;
}
</style>
