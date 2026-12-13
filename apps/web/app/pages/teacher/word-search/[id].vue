<template>
  <WordSearchEditorPage :word-search-id="id" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from '#imports'
import WordSearchEditorPage from '@/pages/WordSearchEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })

const route = useRoute()
const id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
</script>
