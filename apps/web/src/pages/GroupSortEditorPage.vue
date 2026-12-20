<template>
  <div class="group-sort-editor-page">
    <EditorTopBar :type-label="t('gameTypes.groupsort.name')" />
    <h1 class="group-sort-editor-page__title">{{ heading }}</h1>
    <GroupSortEditor :group-sort-id="groupSortId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { GroupSortEditor } from '@/widgets/group-sort-editor'

const props = defineProps<{
  groupSortId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.groupSortId === undefined ? 'teacher.groupSortEditor.headingNew' : 'teacher.groupSortEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.group-sort-editor-page {
  @include editor-column;
}

.group-sort-editor-page__title {
  @include section-title;
}
</style>
