<template>
  <FillBlanksEditorPage />
</template>

<script setup lang="ts">
import FillBlanksEditorPage from '@/pages/FillBlanksEditorPage.vue'

definePageMeta({ name: 'teacher-fill-blanks-new', layout: 'teacher', middleware: 'teacher-auth', editor: true })
</script>
