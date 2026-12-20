<template>
  <div class="fill-blanks-editor-page">
    <EditorTopBar :type-label="t('gameTypes.fillblanks.name')" />
    <h1 class="fill-blanks-editor-page__title">{{ heading }}</h1>
    <FillBlanksEditor :fill-blanks-id="fillBlanksId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { FillBlanksEditor } from '@/widgets/fill-blanks-editor'

const props = defineProps<{
  fillBlanksId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.fillBlanksId === undefined ? 'teacher.fillBlanksEditor.headingNew' : 'teacher.fillBlanksEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.fill-blanks-editor-page {
  @include editor-column;
}

.fill-blanks-editor-page__title {
  @include section-title;
}
</style>
