<template>
  <CrosswordEditor :crossword-id="props.crosswordId" />
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { CrosswordEditor } from '@/widgets/crossword-editor'

const props = defineProps<{
  crosswordId?: string
}>()

const { t } = useI18n()

useSeoMeta({
  title: () => (props.crosswordId ? t('teacher.crosswordEditor.editHeading') : t('teacher.crosswordEditor.newHeading')),
  robots: 'noindex, nofollow',
})
</script>
