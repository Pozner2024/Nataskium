<template>
  <CrosswordEditorPage />
</template>

<script setup lang="ts">
import CrosswordEditorPage from '@/pages/CrosswordEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
