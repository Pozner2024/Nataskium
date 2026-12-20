<template>
  <WordSearchEditorPage :word-search-id="id" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from '#imports'
import WordSearchEditorPage from '@/pages/WordSearchEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], key: (route) => String(route.params.id), editor: true })

const route = useRoute()
const id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
</script>
