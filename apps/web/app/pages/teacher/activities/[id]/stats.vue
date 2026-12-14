<template>
  <TeacherActivityStatsPage :activity-id="String(route.params.id)" />
</template>

<script setup lang="ts">
import { useRoute } from '#imports'
import TeacherActivityStatsPage from '@/pages/TeacherActivityStatsPage.vue'

const route = useRoute()

definePageMeta({
  name: 'teacher-activity-stats',
  layout: 'teacher',
  middleware: 'teacher-auth',
  key: (route) => String(route.params.id),
})
</script>
