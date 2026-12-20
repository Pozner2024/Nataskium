<template>
  <div class="combo-editor-page">
    <EditorTopBar :type-label="t('gameTypes.combo.name')" />
    <h1 class="combo-editor-page__title">{{ heading }}</h1>
    <ComboEditor :combo-id="comboId" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { EditorTopBar } from '@/shared/editor'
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

.combo-editor-page {
  @include editor-column;
}

.combo-editor-page__title {
  @include section-title;
}
</style>
