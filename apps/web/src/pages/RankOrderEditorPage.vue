<template>
  <div class="rank-order-editor-page">
    <h1 class="rank-order-editor-page__title">{{ heading }}</h1>
    <RankOrderEditor :rank-order-id="rankOrderId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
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
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.rank-order-editor-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;

  @include tablet {
    max-width: 820px;
    margin-inline: auto;
    gap: 20px;
  }

  @include desktop {
    padding-top: 12px;
    gap: 24px;
  }
}

.rank-order-editor-page__title {
  @include section-title;
}
</style>
