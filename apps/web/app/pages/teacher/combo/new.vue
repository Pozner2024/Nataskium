<template>
  <ComboEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import ComboEditorPage from '@/pages/ComboEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
