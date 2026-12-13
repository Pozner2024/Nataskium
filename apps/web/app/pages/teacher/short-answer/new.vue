<template>
  <ShortAnswerEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import ShortAnswerEditorPage from '@/pages/ShortAnswerEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
