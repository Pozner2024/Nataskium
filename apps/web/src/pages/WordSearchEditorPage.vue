<template>
  <div class="word-search-editor-page">
    <EditorTopBar :type-label="t('gameTypes.wordsearch.name')" />
    <WordSearchEditor :word-search-id="props.wordSearchId" />
  </div>
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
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

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.word-search-editor-page {
  @include editor-column;
}
</style>
