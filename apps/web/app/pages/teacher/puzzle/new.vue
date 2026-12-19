<template>
  <PuzzleEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import PuzzleEditorPage from '@/pages/PuzzleEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
