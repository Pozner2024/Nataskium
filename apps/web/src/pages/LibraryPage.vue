<template>
  <main class="library-page">
    <LibraryBrowser v-model:selected-group="selectedGroup">
      <template #title>
        <h1 class="library-page__title">{{ t('library.title') }}</h1>
      </template>
      <template #nat>
        <div class="library-page__nat">
          <NatCode v-if="selectedGroup === 'it'" class="library-page__code" follows-cursor :aria-label="t('library.natCodeLabel')" />
          <NatStudy v-else-if="selectedGroup === null" view-box="-100 40 710 435" follows-cursor />
          <component :is="currentNat" v-else follows-cursor />
        </div>
      </template>
    </LibraryBrowser>
  </main>
</template>

<script setup lang="ts">
import { type Component, computed, defineAsyncComponent, ref } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { NAT_SCENE_LOADERS } from '@/shared/nat'
import { LibraryBrowser } from '@/widgets/library-browser'

function asyncNat(loader: () => Promise<Component>): Component {
  return defineAsyncComponent({ loader, suspensible: false })
}

const NatStudy = asyncNat(NAT_SCENE_LOADERS.study)
const NatCode = asyncNat(NAT_SCENE_LOADERS.code)
const NatGalaxy = asyncNat(NAT_SCENE_LOADERS.galaxy)

const NAT_BY_GROUP = new Map<string | null, Component>([
  ['exact', asyncNat(NAT_SCENE_LOADERS.atom)],
  ['creative', asyncNat(NAT_SCENE_LOADERS.painter)],
  ['natural', asyncNat(NAT_SCENE_LOADERS.saturn)],
  ['humanities', asyncNat(NAT_SCENE_LOADERS.letters)],
  ['vocational', asyncNat(NAT_SCENE_LOADERS.master)],
  ['skills', asyncNat(NAT_SCENE_LOADERS.puzzle)],
  ['other', asyncNat(NAT_SCENE_LOADERS.kaleidoscope)],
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
    font-size: var(--text-4xl);
    text-wrap: balance;
  }

  @include desktop {
    font-size: var(--text-6xl);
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
