<template>
  <span class="app-skeleton" :style="style" aria-hidden="true" />
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  width?: string
  height?: string
  radius?: string
  aspectRatio?: string
}>()

const style = computed(() => ({
  width: props.width,
  height: props.height,
  borderRadius: props.radius,
  aspectRatio: props.aspectRatio,
}))
</script>

<style scoped lang="scss">
.app-skeleton {
  position: relative;
  display: block;
  width: 100%;
  overflow: hidden;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.08);

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent, rgb(var(--rgb-blue) / 0.08), transparent);
    transform: translateX(-100%);
    animation: app-skeleton-shimmer 1.5s ease-in-out infinite;
  }
}

@keyframes app-skeleton-shimmer {
  100% {
    transform: translateX(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-skeleton {
    background: rgb(var(--rgb-blue) / 0.1);

    &::after {
      content: none;
    }
  }
}
</style>
