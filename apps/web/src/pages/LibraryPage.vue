<template>
  <main class="library-page">
    <h1 class="library-page__title">{{ t('library.title') }}</h1>
    <LibraryGroupTiles />
  </main>
</template>

<script setup lang="ts">
import { useI18n, useSeoMeta } from '#imports'
import { LibraryGroupTiles } from '@/widgets/library-groups'

const { t } = useI18n()

useSeoMeta({ title: () => t('library.title') })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.library-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: calc(var(--container-max) + 2 * var(--gutter));
  margin-inline: auto;
  padding: 16px var(--gutter) 32px;

  @include tablet {
    gap: 24px;
    padding: 24px var(--gutter) 48px;
  }

  @include desktop {
    gap: 28px;
    padding: 32px var(--gutter) 64px;
  }
}

.library-page__title {
  @include section-title;

  // «Aufgabenbibliothek» на 360px не влезает в строку
  hyphens: auto;
}
</style>
