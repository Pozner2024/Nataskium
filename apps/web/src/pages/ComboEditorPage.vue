<template>
  <div class="combo-editor-page">
    <h1 class="combo-editor-page__title">{{ heading }}</h1>
    <ComboEditor :combo-id="comboId" />
  </div>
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
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.combo-editor-page {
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

.combo-editor-page__title {
  @include section-title;
}
</style>
