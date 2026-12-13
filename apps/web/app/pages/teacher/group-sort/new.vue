<template>
  <GroupSortEditorPage />
</template>

<script setup lang="ts">
import { definePageMeta } from '#imports'
import GroupSortEditorPage from '@/pages/GroupSortEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })
</script>
