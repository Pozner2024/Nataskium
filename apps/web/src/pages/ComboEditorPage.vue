<template>
  <h1 class="combo-editor-page__title">{{ heading }}</h1>
  <ComboEditor :combo-id="comboId" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { ComboEditor } from '@/widgets/combo-editor'

const props = defineProps<{
  comboId?: string
}>()

const { t } = useI18n()

const heading = computed(() =>
  t(props.comboId === undefined ? 'teacher.comboEditor.headingNew' : 'teacher.comboEditor.headingEdit'),
)

useSeoMeta({ title: () => heading.value, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.combo-editor-page__title {
  @include section-title;
}
</style>
