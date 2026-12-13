<template>
  <RankOrderEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import RankOrderEditorPage from '@/pages/RankOrderEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
