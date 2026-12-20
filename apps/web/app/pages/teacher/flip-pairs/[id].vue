<template>
  <FlipPairsEditorPage :flip-pairs-id="id" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useRoute } from '#imports'
import FlipPairsEditorPage from '@/pages/FlipPairsEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], key: (route) => String(route.params.id), editor: true })

const route = useRoute()
const id = computed(() => String(route.params.id))
</script>
