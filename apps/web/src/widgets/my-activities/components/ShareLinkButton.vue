<template>
  <button
    class="share-link-button"
    :class="{ 'share-link-button--compact': compact }"
    type="button"
    :aria-label="t('teacher.activities.shareLabel', { title })"
    @click="emit('share')"
  >
    <svg v-if="!compact" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="18" cy="5" r="2.75" />
      <circle cx="6" cy="12" r="2.75" />
      <circle cx="18" cy="19" r="2.75" />
      <path d="M8.5 10.7l7-4.4M8.5 13.3l7 4.4" />
    </svg>
    <span class="share-link-button__text">{{ compact || shortLabel ? t('teacher.activities.share') : t('teacher.activities.shareFull') }}</span>
  </button>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'

defineProps<{
  title: string
  // Короткая подпись без иконки: в узкой плитке полная фраза не помещается
  compact?: boolean
  // Короткая подпись с иконкой: в списке рядом с кнопкой «Отчёт» на узком экране
  shortLabel?: boolean
}>()

const emit = defineEmits<{
  share: []
}>()

const { t } = useI18n()
</script>

<style scoped lang="scss">
.share-link-button {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.24);
  }

  svg {
    flex: none;
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.share-link-button--compact {
  padding: 0 6px;
  font-size: var(--text-s);
}

.share-link-button__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .share-link-button {
    transition: none;
  }
}
</style>
