<template>
  <div class="missing-letters-editor-page">
    <EditorTopBar :type-label="t('gameTypes.missingletters.name')" />
    <h1 class="missing-letters-editor-page__title">{{ heading }}</h1>
    <MissingLettersEditor :missing-letters-id="missingLettersId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { MissingLettersEditor } from '@/widgets/missing-letters-editor'

const props = defineProps<{
  missingLettersId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(
    props.missingLettersId === undefined
      ? 'teacher.missingLettersEditor.headingNew'
      : 'teacher.missingLettersEditor.headingEdit',
  ),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.missing-letters-editor-page {
  @include editor-column;
}

.missing-letters-editor-page__title {
  @include section-title;
}
</style>
