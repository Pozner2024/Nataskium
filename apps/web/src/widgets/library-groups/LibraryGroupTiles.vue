<template>
  <nav class="library-group-tiles" :aria-label="t('library.groupsLabel')">
    <ul v-if="groups.length > 0" class="library-group-tiles__grid">
      <li
        v-for="group in groups"
        :key="group.slug"
        class="library-group-tiles__item"
      >
        <component
          :is="NAT_BY_GROUP[group.slug] ? StillNat : 'div'"
          class="library-group-tiles__tile"
          :class="tileModifier(group.slug)"
        >
          <NuxtLink class="library-group-tiles__link" :to="localePath(libraryGroupPath(group.slug))">
            <span class="library-group-tiles__name">{{ group.name }}</span>
            <span class="library-group-tiles__arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </span>
          </NuxtLink>
          <div v-if="NAT_BY_GROUP[group.slug]" class="library-group-tiles__nat" aria-hidden="true">
            <component :is="NAT_BY_GROUP[group.slug]" tabindex="-1" aria-hidden="true" />
          </div>
        </component>
      </li>
    </ul>
    <ul v-else-if="!isFailed" class="library-group-tiles__grid" aria-hidden="true">
      <li v-for="n in SKELETON_COUNT" :key="n" class="library-group-tiles__skeleton">
        <AppSkeleton height="100%" radius="var(--radius-l)" />
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { libraryGroupPath } from '@nataskium/shared/routes'
import { type Component, defineAsyncComponent, onMounted } from 'vue'
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { useLibraryGroups } from '@/entities/library'
import { AppSkeleton } from '@/shared'
import { NAT_SCENE_LOADERS } from '@/shared/nat'
import StillNat from './components/StillNat.vue'

type Accent = 'blue' | 'green' | 'orange'

function asyncNat(loader: () => Promise<Component>): Component {
  return defineAsyncComponent({ loader, suspensible: false })
}

// Нат — на четырёх плитках в шахматном порядке сетки 2 × 4 (ADR-0007). Порядок групп задаёт БД
const NAT_BY_GROUP: Partial<Record<string, Component>> = {
  exact: asyncNat(NAT_SCENE_LOADERS.geometry),
  natural: asyncNat(NAT_SCENE_LOADERS.galaxy),
  humanities: asyncNat(NAT_SCENE_LOADERS.letters),
  other: asyncNat(NAT_SCENE_LOADERS.brain),
}

// Плитки без Ната различаются цветом бренда; соседние по диагонали — разного цвета
const ACCENT_BY_GROUP: Partial<Record<string, Accent>> = {
  creative: 'orange',
  it: 'green',
  vocational: 'blue',
  skills: 'orange',
}

const SKELETON_COUNT = 8

const { t } = useI18n()
const localePath = useLocalePath()
const { groups, isFailed, load } = useLibraryGroups()

function tileModifier(slug: string): string {
  if (NAT_BY_GROUP[slug]) return 'library-group-tiles__tile--nat'
  return `library-group-tiles__tile--${ACCENT_BY_GROUP[slug] ?? 'blue'}`
}

onMounted(load)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

$tile-radius: var(--radius-l);
$nat-viewbox-width: 710;

.library-group-tiles__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: 1fr;
  gap: 12px;
  min-height: 740px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    min-height: 408px;
  }

  @include desktop {
    gap: 20px;
    min-height: 492px;
  }
}

.library-group-tiles__skeleton {
  min-height: 176px;

  @include tablet {
    min-height: 196px;
  }

  @include desktop {
    min-height: 236px;
  }
}

.library-group-tiles__item {
  display: flex;
}

.library-group-tiles__tile {
  --tile-rgb: var(--rgb-blue);
  --tile-color: var(--color-blue);

  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 1fr auto;
  grid-template-areas:
    'nat'
    'name';
  width: 100%;
  min-height: 176px;
  padding: 14px 12px;
  border-radius: $tile-radius;
  overflow: hidden;
  container-type: inline-size;
  border: 1px solid rgb(var(--tile-rgb) / 0.25);
  background: var(--color-white);
  box-shadow: 0 6px 18px rgb(var(--rgb-night) / 0.08);
  color: var(--color-text);
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;

  @include tablet {
    min-height: 196px;
  }

  @include desktop {
    min-height: 236px;
    padding: 18px 16px;
  }

  @media (hover: hover) {
    &:hover {
      border-color: rgb(var(--tile-rgb) / 0.55);
      box-shadow: 0 12px 26px rgb(var(--rgb-night) / 0.14);
      transform: translateY(-2px);
    }
  }

  &:active {
    transform: translateY(0);
  }

  // Яркие дорожки платы цвета раздела — плитка без иллюстрации не выглядит пустой. Узор занимает верх до левой
  // рамки и неровным пятном уходит по диагонали в правый угол; к названию гаснет, текст стоит на чистом белом.
  // Пятно — сумма нескольких градиентов, пересечённая с узором
  &::before {
    $pattern: url('@/assets/images/nataskium-pcb-pattern.svg') 100% 0 / 260px auto no-repeat;
    $spot:
      radial-gradient(circle at 100% 0%, #000 0%, #000 30%, transparent 62%),
      radial-gradient(circle at 62% 8%, #000 0%, transparent 34%),
      radial-gradient(circle at 100% 46%, #000 0%, transparent 30%),
      linear-gradient(to bottom left, #000 0%, #000 22%, transparent 52%),
      linear-gradient(to bottom, #000 0%, #000 12%, transparent 30%);

    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: var(--tile-color);
    -webkit-mask: $pattern, $spot;
    -webkit-mask-composite: source-in, source-over, source-over, source-over, source-over;
    mask: $pattern, $spot;
    mask-composite: intersect, add, add, add, add;
  }

  // Цветная «контактная площадка» над названием
  &::after {
    content: '';
    grid-area: nat;
    align-self: end;
    width: 28px;
    height: 6px;
    margin-bottom: 10px;
    border-radius: 3px;
    background: var(--tile-color);
  }
}

.library-group-tiles__tile--green {
  --tile-rgb: var(--rgb-green);
  --tile-color: var(--color-green);
}

.library-group-tiles__tile--orange {
  --tile-rgb: var(--rgb-orange);
  --tile-color: var(--color-orange);
}

// Плитки с Натом — цвет низа футера, вокруг Ната лёгкое синее свечение
.library-group-tiles__tile--nat {
  background:
    radial-gradient(circle at 50% 38%, rgb(var(--rgb-blue) / 0.45) 0%, rgb(var(--rgb-blue) / 0.12) 45%, transparent 70%),
    var(--color-night);
  border-color: rgb(var(--rgb-blue-light) / 0.28);
  color: var(--color-white);

  &::before,
  &::after {
    content: none;
  }

  @media (hover: hover) {
    &:hover {
      border-color: rgb(var(--rgb-blue-light) / 0.65);
      box-shadow: 0 14px 28px rgb(var(--rgb-night) / 0.28);
    }
  }
}

.library-group-tiles__link {
  grid-area: name;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;

  // Вся плитка кликабельна: ссылка растянута на карточку, Нат оживает при наведении на карточку
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  // Рамка фокуса — на всей плитке: у плитки overflow: hidden, рамку ссылки она бы обрезала
  &:focus-visible {
    outline: none;
  }

  @media (hover: hover) {
    &:hover .library-group-tiles__name {
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 4px;
    }
  }
}

.library-group-tiles__arrow {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgb(var(--tile-rgb) / 0.12);
  color: var(--tile-color);
  transition:
    transform 0.2s ease,
    background-color 0.2s ease;

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @include desktop {
    width: 32px;
    height: 32px;

    svg {
      width: 17px;
      height: 17px;
    }
  }

  .library-group-tiles__tile--nat & {
    background: rgb(var(--rgb-white) / 0.16);
    color: var(--color-white);
  }

  @media (hover: hover) {
    .library-group-tiles__tile:hover & {
      background: rgb(var(--tile-rgb) / 0.22);
      transform: translateX(3px);
    }

    .library-group-tiles__tile--nat:hover & {
      background: rgb(var(--rgb-white) / 0.28);
    }
  }
}

.library-group-tiles__tile:has(.library-group-tiles__link:focus-visible) {
  outline: 3px solid var(--focus-color);
  outline-offset: 3px;
}

.library-group-tiles__name {
  display: block;
  font-size: var(--text-l);
  font-weight: 800;
  line-height: 1.2;
  hyphens: auto;
  overflow-wrap: break-word;

  @include desktop {
    font-size: var(--text-xl);
  }
}

.library-group-tiles__nat {
  --nat-unit: 0.34px;

  @supports (width: 1cqi) {
    --nat-unit: calc(118cqi / #{$nat-viewbox-width});
  }

  position: relative;
  grid-area: nat;
  justify-self: center;
  align-self: center;
  margin: -22px 0 -10px;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .library-group-tiles__tile,
  .library-group-tiles__arrow {
    transition: none;
  }

  .library-group-tiles__tile:hover,
  .library-group-tiles__tile:hover .library-group-tiles__arrow {
    transform: none;
  }
}
</style>
