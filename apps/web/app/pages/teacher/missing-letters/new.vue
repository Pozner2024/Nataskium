<template>
  <MissingLettersEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import MissingLettersEditorPage from '@/pages/MissingLettersEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
