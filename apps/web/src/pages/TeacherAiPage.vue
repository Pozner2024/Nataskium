<template>
  <h1 class="teacher-ai-page__title">{{ t('aiForm.pageTitle') }}</h1>
  <CreateModeSwitch mode="ai" />
  <AiActivityForm />
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { AiActivityForm, CreateModeSwitch } from '@/features/ai-activity-form'

const { t } = useI18n()

useSeoMeta({ title: () => t('aiForm.pageTitle'), robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.teacher-ai-page__title {
  @include section-title;
}
</style>
