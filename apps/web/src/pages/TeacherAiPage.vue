<template>
  <h1 class="teacher-ai-page__title">{{ t('aiForm.pageTitle') }}</h1>
  <CreateModeSwitch mode="ai" />
  <AiActivityForm :run-authorized="authorizedRequest" @generated="onGenerated" />
</template>

<script setup lang="ts">
import { QUIZ_ACTIVITY } from '@nataskium/shared/schemas'
import { navigateTo, useI18n, useLocalePath, useSeoMeta } from '#imports'
import { AiActivityForm, CreateModeSwitch, type AiFormGeneratedPayload } from '@/features/ai-activity-form'
import { authorizedRequest } from '@/features/auth'
import { TEACHER_PATHS } from '@/shared'
import { useQuizEditorStore } from '@/widgets/quiz-editor'

const { t } = useI18n()
const localePath = useLocalePath()
const quizEditorStore = useQuizEditorStore()

useSeoMeta({ title: () => t('aiForm.pageTitle'), robots: 'noindex, nofollow' })

async function onGenerated({ result, settings }: AiFormGeneratedPayload): Promise<void> {
  if (result.kind !== QUIZ_ACTIVITY) return
  quizEditorStore.applyGeneratedDraft({
    title: result.title,
    questions: result.questions,
    showAnswers: settings.showAnswers,
    gradingScale: settings.gradingScale,
    timer: settings.timer,
    introTheme: settings.introTheme,
  })
  await navigateTo(localePath(TEACHER_PATHS.quizNew))
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.teacher-ai-page__title {
  @include section-title;
}
</style>
