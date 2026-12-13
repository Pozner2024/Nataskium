<template>
  <TeacherPlanPage />
</template>

<script setup lang="ts">
import TeacherPlanPage from '@/pages/TeacherPlanPage.vue'

definePageMeta({ name: 'teacher-plan', layout: 'teacher', middleware: 'teacher-auth' })
</script>
