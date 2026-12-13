<template>
  <AnagramEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import AnagramEditorPage from '@/pages/AnagramEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
