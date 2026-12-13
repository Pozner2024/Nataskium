<template>
  <WordSearchEditorPage />
</template>

<script setup lang="ts">
import WordSearchEditorPage from '@/pages/WordSearchEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
