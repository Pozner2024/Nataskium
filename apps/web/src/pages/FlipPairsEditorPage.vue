<template>
  <h1 class="flip-pairs-editor-page__title">{{ heading }}</h1>
  <FlipPairsEditor :flip-pairs-id="flipPairsId" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { FlipPairsEditor } from '@/widgets/flip-pairs-editor'

const props = defineProps<{
  flipPairsId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.flipPairsId === undefined ? 'teacher.flipPairsEditor.headingNew' : 'teacher.flipPairsEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.flip-pairs-editor-page__title {
  @include section-title;
}
</style>
