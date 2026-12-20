<template>
  <div class="puzzle-editor-page">
    <EditorTopBar :type-label="t('gameTypes.puzzle.name')" />
    <h1 class="puzzle-editor-page__title">{{ heading }}</h1>
    <PuzzleEditor :puzzle-id="puzzleId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { PuzzleEditor } from '@/widgets/puzzle-editor'

const props = defineProps<{
  puzzleId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.puzzleId === undefined ? 'teacher.puzzleEditor.headingNew' : 'teacher.puzzleEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.puzzle-editor-page {
  @include editor-column;
}

.puzzle-editor-page__title {
  @include section-title;
}
</style>
