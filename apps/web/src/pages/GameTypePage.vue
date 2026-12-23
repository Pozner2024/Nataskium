<template>
  <main v-if="kind" class="game-type-page">
    <header class="game-type-page__head">
      <GameTypePreview class="game-type-page__preview" :type="kind" />
      <h1 class="game-type-page__title">{{ t(`gameTypes.${kind}.name`) }}</h1>
    </header>
    <p class="game-type-page__about">{{ t(`gameTypes.${kind}.description`) }}</p>
    <AppButton class="game-type-page__create" :to="localePath(newActivityPath(kind))">{{ t('gameTypes.create') }}</AppButton>

    <h2 class="game-type-page__examples">{{ t('gameTypes.examples') }}</h2>
    <LibraryBrowser :key="kind" :type="kind" />
  </main>
</template>

<script setup lang="ts">
import { newActivityPath, parseGameTypeSlug } from '@nataskium/shared/routes'
import { computed, watch } from 'vue'
import { createError, showError, useI18n, useLocalePath, useSeoMeta } from '#imports'
import { GameTypePreview } from '@/entities/activity'
import { AppButton } from '@/shared'
import { LibraryBrowser } from '@/widgets/library-browser'

const NOT_FOUND_CODE = 404

const props = defineProps<{ slug: string }>()

const { t } = useI18n()
const localePath = useLocalePath()

const kind = computed(() => parseGameTypeSlug(props.slug))

// Неизвестный тип — настоящий 404: адреса типов известны заранее (и при SPA-переходе тоже)
if (kind.value === null) throw createError({ status: NOT_FOUND_CODE, fatal: true })

watch(kind, (next) => {
  if (next === null) showError(createError({ status: NOT_FOUND_CODE, fatal: true }))
})

useSeoMeta({
  title: () => (kind.value === null ? '' : t(`gameTypes.${kind.value}.name`)),
  description: () => (kind.value === null ? '' : t(`gameTypes.${kind.value}.description`)),
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.game-type-page {
  @include container;

  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px var(--gutter) 32px;

  @include tablet {
    gap: 20px;
    padding: 24px var(--gutter) 48px;
  }

  @include desktop {
    gap: 24px;
    padding: 32px var(--gutter) 64px;
  }
}

.game-type-page__head {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  align-items: center;
  gap: 12px;

  @include tablet {
    grid-template-columns: 112px minmax(0, 1fr);
    gap: 20px;
  }
}

.game-type-page__title {
  @include section-title;

  font-size: var(--text-2xl);
  hyphens: auto;

  @include tablet {
    font-size: var(--text-4xl);
  }

  @include desktop {
    font-size: var(--text-5xl);
  }
}

.game-type-page__about {
  margin: 0;
  font-size: var(--text-m);
  line-height: 1.5;

  @include tablet {
    max-width: 65ch;
    font-size: var(--text-l);
  }
}

// Два класса: ширина по умолчанию у AppButton — 280px, и длинная подпись переносилась на вторую строку
.game-type-page .game-type-page__create {
  width: 100%;
  max-width: 360px;
}

.game-type-page__examples {
  margin: 16px 0 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.25;

  @include tablet {
    margin-top: 24px;
    font-size: var(--text-3xl);
  }
}
</style>
