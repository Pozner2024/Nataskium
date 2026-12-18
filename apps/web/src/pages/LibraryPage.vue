<template>
  <main class="library-page">
    <LibraryBrowser v-model:selected-group="selectedGroup">
      <template #title>
        <h1 class="library-page__title">{{ t('library.title') }}</h1>
      </template>
      <template #nat>
        <div class="library-page__nat">
          <NatCode v-if="currentNat === NatCode" class="library-page__code" follows-cursor :aria-label="t('library.natCodeLabel')" />
          <NatStudy v-else-if="currentNat === NatStudy" view-box="-100 40 710 435" follows-cursor />
          <component :is="currentNat" v-else follows-cursor />
        </div>
      </template>
    </LibraryBrowser>
  </main>
</template>

<script setup lang="ts">
import { type Component, computed, ref } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { NatAtom, NatCode, NatGalaxy, NatKaleidoscope, NatLetters, NatMaster, NatPainter, NatPuzzle, NatSaturn, NatStudy } from '@/shared'
import { LibraryBrowser } from '@/widgets/library-browser'

const NAT_BY_GROUP = new Map<string | null, Component>([
  [null, NatStudy],
  ['exact', NatAtom],
  ['creative', NatPainter],
  ['natural', NatSaturn],
  ['humanities', NatLetters],
  ['it', NatCode],
  ['vocational', NatMaster],
  ['skills', NatPuzzle],
  ['other', NatKaleidoscope],
])

const { t } = useI18n()
const selectedGroup = ref<string | null>(null)
const currentNat = computed(() => NAT_BY_GROUP.get(selectedGroup.value) ?? NatGalaxy)

useSeoMeta({ title: () => t('library.title') })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

$nat-viewbox-width: 710;

.library-page {
  --library-gutter: 10px;

  width: 100%;
  max-width: calc(var(--container-max) + 2 * var(--gutter));
  margin-inline: auto;
  padding: 0 var(--library-gutter) 32px;

  @include tablet {
    --library-gutter: var(--gutter);

    padding-bottom: 48px;
  }

  @include desktop {
    padding-bottom: 64px;
  }
}

.library-page__title {
  @include section-title;

  grid-area: 1 / 1;
  align-self: end;
  font-size: min(27px, 7.55cqi);
  letter-spacing: -0.035em;
  hyphens: auto;

  &:lang(ru) {
    hyphens: none;
  }

  &:lang(de) {
    text-wrap: balance;
  }

  @include tablet {
    font-size: 34px;
    text-wrap: balance;
  }

  @include desktop {
    font-size: 46px;
  }
}

.library-page__nat {
  --nat-unit: calc(100cqi / #{$nat-viewbox-width});

  container-type: inline-size;
  grid-area: 1 / 2 / 3 / 3;
  place-self: center end;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
  width: min(100%, 192px);
  aspect-ratio: 1;

  @include tablet {
    width: 100%;
    margin-block: -12%;
  }

  :deep(.nat-figure__body) {
    // У художника и информатика фильтр корпуса задан inline.
    filter: var(--nat-body-shadow) !important;
  }

  &:has(:focus-visible) {
    outline: 2px solid var(--focus-color);
    outline-offset: -10px;
    border-radius: 50%;
  }
}

.library-page__code {
  // Компенсируем scale(.77) группы с корпусом в NatCode.
  --nat-unit: calc(100cqi / #{$nat-viewbox-width} / 0.77);
}
</style>
