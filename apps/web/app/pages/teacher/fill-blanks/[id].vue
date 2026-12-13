<template>
  <FillBlanksEditorPage :fill-blanks-id="String(route.params.id)" />
</template>

<script setup lang="ts">
import { useRoute } from '#imports'
import FillBlanksEditorPage from '@/pages/FillBlanksEditorPage.vue'

const route = useRoute()

definePageMeta({ name: 'teacher-fill-blanks-edit', layout: 'teacher', middleware: 'teacher-auth', key: (route) => String(route.params.id), editor: true })
</script>
