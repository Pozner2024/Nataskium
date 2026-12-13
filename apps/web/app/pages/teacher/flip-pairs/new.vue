<template>
  <FlipPairsEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import FlipPairsEditorPage from '@/pages/FlipPairsEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
