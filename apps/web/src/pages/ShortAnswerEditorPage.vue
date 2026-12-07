<template>
  <h1 class="short-answer-editor-page__title">{{ heading }}</h1>
  <ShortAnswerEditor :short-answer-id="shortAnswerId" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { ShortAnswerEditor } from '@/widgets/short-answer-editor'

const props = defineProps<{
  shortAnswerId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.shortAnswerId === undefined ? 'teacher.shortAnswerEditor.headingNew' : 'teacher.shortAnswerEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.short-answer-editor-page__title {
  @include section-title;
}
</style>
