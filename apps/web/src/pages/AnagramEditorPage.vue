<template>
  <div class="anagram-editor-page">
    <EditorTopBar :type-label="t('gameTypes.anagram.name')" />
    <h1 class="anagram-editor-page__title">{{ heading }}</h1>
    <AnagramEditor :anagram-id="anagramId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { AnagramEditor } from '@/widgets/anagram-editor'

const props = defineProps<{
  anagramId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.anagramId === undefined ? 'teacher.anagramEditor.headingNew' : 'teacher.anagramEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.anagram-editor-page {
  @include editor-column;
}

.anagram-editor-page__title {
  @include section-title;
}
</style>
