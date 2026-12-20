<template>
  <div class="rank-order-editor-page">
    <EditorTopBar :type-label="t('gameTypes.rankorder.name')" />
    <h1 class="rank-order-editor-page__title">{{ heading }}</h1>
    <RankOrderEditor :rank-order-id="rankOrderId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
import { RankOrderEditor } from '@/widgets/rank-order-editor'

const props = defineProps<{
  rankOrderId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.rankOrderId === undefined ? 'teacher.rankOrderEditor.headingNew' : 'teacher.rankOrderEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.rank-order-editor-page {
  @include editor-column;
}

.rank-order-editor-page__title {
  @include section-title;
}
</style>
