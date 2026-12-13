<template>
  <TeacherAiPage />
</template>

<script setup lang="ts">
import TeacherAiPage from '@/pages/TeacherAiPage.vue'

definePageMeta({ name: 'teacher-ai', layout: 'teacher', middleware: 'teacher-auth', editor: true })
</script>
