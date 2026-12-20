<template>
  <div class="matching-editor-page">
    <EditorTopBar :type-label="t('gameTypes.matching.name')" />
    <h1 class="matching-editor-page__title">{{ heading }}</h1>
    <MatchingEditor :matching-id="matchingId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { MatchingEditor } from '@/widgets/matching-editor'

const props = defineProps<{
  matchingId?: string
}>()

const { t } = useI18n()

const heading = computed(() => t(props.matchingId === undefined ? 'teacher.matchingEditor.headingNew' : 'teacher.matchingEditor.headingEdit'))

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.matching-editor-page {
  @include editor-column;
}

.matching-editor-page__title {
  @include section-title;
}
</style>
