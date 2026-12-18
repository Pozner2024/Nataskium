<template>
  <p v-if="result.grade !== null">
    {{ t('play.grade', { grade: result.gradeTranslation ? formatGradeLabel(result.gradeTranslation, t) : result.grade }) }}
  </p>
</template>

<script setup lang="ts">
import type { QuizResult } from '@nataskium/shared/grading'
import { useI18n } from '#imports'
import { formatGradeLabel } from '../lib'

defineProps<{ result: QuizResult }>()

const { t } = useI18n()
</script>
