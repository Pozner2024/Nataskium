<template>
  <WordSearchEditor :word-search-id="props.wordSearchId" />
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { WordSearchEditor } from '@/widgets/word-search-editor'

const props = defineProps<{
  wordSearchId?: string
}>()

const { t } = useI18n()

useSeoMeta({
  title: () => (props.wordSearchId ? t('teacher.wordSearchEditor.editHeading') : t('teacher.wordSearchEditor.newHeading')),
  robots: 'noindex, nofollow',
})
</script>
