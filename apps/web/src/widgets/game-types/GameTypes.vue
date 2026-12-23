<template>
  <section id="games" class="game-types" aria-labelledby="game-types-title" data-pcb>
    <PcbGlow />
    <div class="game-types__inner">
      <h2 id="game-types-title" class="game-types__title">{{ t('home.gameTypes.title') }}</h2>
      <p class="game-types__subtitle">{{ t('home.gameTypes.subtitle') }}</p>

      <ul
        id="game-types-list"
        class="game-types__list"
        :class="{ 'game-types__list--collapsed': !isExpanded }"
      >
        <li v-for="type in visibleTypes" :key="type" class="game-types__item">
          <GameTypeCard :type="type" :to="localePath(gameTypePath(type))" />
        </li>
      </ul>

      <button
        v-if="hasMore"
        class="game-types__more"
        type="button"
        :aria-expanded="isExpanded"
        aria-controls="game-types-list"
        @click="isExpanded = !isExpanded"
      >
        {{ isExpanded ? t('home.gameTypes.showLess') : t('home.gameTypes.showMore') }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { gameTypePath } from '@nataskium/shared/routes'
import { computed, ref } from 'vue'
import { useI18n, useLocalePath } from '#imports'
import { ACTIVITY_TYPE_ORDER, GameTypeCard, type ActivityType } from '@/entities/activity'
import { PcbGlow } from '@/shared'

const FEATURED_GAME_TYPES: readonly ActivityType[] = ['quiz', 'crossword', 'wordsearch']
const COLLAPSED_WIDE_COUNT = 6

const { t } = useI18n()
const localePath = useLocalePath()
const isExpanded = ref(false)

const orderedTypes: ActivityType[] = [
  ...FEATURED_GAME_TYPES.filter((type) => ACTIVITY_TYPE_ORDER.includes(type)),
  ...ACTIVITY_TYPE_ORDER.filter((type) => !FEATURED_GAME_TYPES.includes(type)),
]

const hasMore = orderedTypes.length > COLLAPSED_WIDE_COUNT
const visibleTypes = computed(() =>
  isExpanded.value ? orderedTypes : orderedTypes.slice(0, COLLAPSED_WIDE_COUNT),
)
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.game-types {
  @include section;

  @include board-zones(radial-gradient(ellipse 70% 40% at 0% 95%, #000 0%, transparent 100%));

  background: var(--color-white);
}

.game-types__inner {
  @include container;

  display: flex;
  flex-direction: column;
  gap: inherit;
}

.game-types__title {
  @include section-title;
}

.game-types__subtitle {
  margin: 0;
  font-size: var(--text-m);
  line-height: 1.5;

  @include tablet {
    max-width: 60ch;
  }

  @include desktop {
    font-size: var(--text-l);
    line-height: 1.55;
  }
}

.game-types__list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  @include desktop {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
  }
}

.game-types__list--collapsed .game-types__item:nth-child(n + 4) {
  display: none;

  @include tablet {
    display: block;
  }
}

.game-types__more {
  align-self: center;
  min-height: 44px;
  margin-top: 4px;
  padding: 10px 22px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.35);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;

  &:hover {
    border-color: var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.06);
  }

  &:focus-visible {
    outline: 3px solid rgb(var(--rgb-blue) / 0.35);
    outline-offset: 2px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-types__more {
    transition: none;
  }
}
</style>
