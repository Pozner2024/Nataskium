<template>
  <div class="crossword-editor-page">
    <EditorTopBar :type-label="t('gameTypes.crossword.name')" />
    <CrosswordEditor :crossword-id="props.crosswordId" />
  </div>
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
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

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.crossword-editor-page {
  @include editor-column;
}
</style>
