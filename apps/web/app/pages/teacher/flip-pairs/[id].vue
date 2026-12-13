<template>
  <FlipPairsEditorPage :flip-pairs-id="id" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useRoute } from '#imports'
import FlipPairsEditorPage from '@/pages/FlipPairsEditorPage.vue'

definePageMeta({ layout: 'teacher', middleware: ['teacher-auth'], editor: true })

const route = useRoute()
const id = computed(() => String(route.params.id))
</script>
