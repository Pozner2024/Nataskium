<template>
  <TeacherTrashPage />
</template>

<script setup lang="ts">
import TeacherTrashPage from '@/pages/TeacherTrashPage.vue'

definePageMeta({ name: 'teacher-trash', layout: 'teacher', middleware: 'teacher-auth' })
</script>
