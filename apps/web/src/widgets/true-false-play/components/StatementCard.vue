<template>
  <h1 ref="heading" class="statement-card" tabindex="-1">{{ text }}</h1>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { focusInPlace } from '@/shared'

defineProps<{ text: string }>()

const heading = useTemplateRef<HTMLElement>('heading')

defineExpose({ focus: () => focusInPlace(heading.value) })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.statement-card {
  display: grid;
  place-items: center;
  min-height: 140px;
  margin: 22px 0 0;
  padding: 20px 16px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-l);
  background: var(--g-surface);
  color: var(--g-text);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;

  @include tablet {
    min-height: 180px;
    padding: 28px 32px;
    font-size: var(--text-4xl);
  }

  @include desktop {
    min-height: 220px;
    font-size: var(--text-5xl);
  }

  :fullscreen & {
    @include desktop {
      min-height: 260px;
      font-size: var(--text-6xl);
    }
  }
}
</style>
