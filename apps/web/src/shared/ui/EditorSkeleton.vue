<template>
  <div class="editor-skeleton">
    <p class="editor-skeleton__sr-only" role="status">{{ label }}</p>
    <div class="editor-skeleton__card" aria-hidden="true">
      <AppSkeleton width="40%" height="16px" radius="var(--radius-xs)" />
      <AppSkeleton height="48px" radius="var(--radius-m)" />
    </div>
    <div v-for="n in BLOCK_COUNT" :key="n" class="editor-skeleton__card" aria-hidden="true">
      <AppSkeleton width="32%" height="18px" radius="var(--radius-xs)" />
      <AppSkeleton height="48px" radius="var(--radius-m)" />
      <div class="editor-skeleton__row">
        <AppSkeleton height="44px" radius="var(--radius-s)" />
        <AppSkeleton height="44px" radius="var(--radius-s)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppSkeleton from './AppSkeleton.vue'

defineProps<{
  label: string
}>()

const BLOCK_COUNT = 2
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.editor-skeleton {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 50vh;
}

.editor-skeleton__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.editor-skeleton__card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    padding: 20px;
  }
}

.editor-skeleton__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;

  @include tablet {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
