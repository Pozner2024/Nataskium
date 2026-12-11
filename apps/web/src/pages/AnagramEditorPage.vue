<template>
  <div class="anagram-editor-page">
    <h1 class="anagram-editor-page__title">{{ heading }}</h1>
    <AnagramEditor :anagram-id="anagramId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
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
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.anagram-editor-page {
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

.anagram-editor-page__title {
  @include section-title;
}
</style>
