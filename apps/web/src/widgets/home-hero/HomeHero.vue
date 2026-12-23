<template>
  <section class="home-hero" aria-labelledby="home-hero-title" data-pcb>
    <PcbGlow />
    <div class="home-hero__inner">
      <h1 id="home-hero-title" class="home-hero__title">
        {{ t('home.hero.titleLine1') }}<br>
        {{ t('home.hero.titleLine2') }}
        <span class="home-hero__title-mark">
          {{ t('home.hero.titleMark') }}
          <svg class="home-hero__title-wave" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true">
            <path d="M3 8 Q 10 0 17 8 T 31 8 T 45 8 T 59 8 T 73 8 T 87 8 T 101 8 T 115 8" vector-effect="non-scaling-stroke" />
          </svg>
        </span>
      </h1>

      <div class="home-hero__actions">
        <NuxtLink class="home-hero__action home-hero__action--active" :to="localePath(TEACHER_PATHS.create)">
          {{ t('home.hero.cta') }}
        </NuxtLink>

        <NuxtLink class="home-hero__action home-hero__action--inactive" :to="localePath(TEACHER_PATHS.ai)">
          {{ t('home.hero.ctaAi') }}
        </NuxtLink>
      </div>

      <div class="home-hero__nat">
        <NatExplorer :follows-cursor="false" />
      </div>

      <ul class="home-hero__points">
        <li class="home-hero__point">
          <span class="home-hero__icon home-hero__icon--blue" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <rect x="3.5" y="2.5" width="13" height="17" rx="3" fill="#fff" />
              <path d="M7 7.5h6M7 11h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              <circle cx="17.5" cy="17.5" r="5" fill="currentColor" stroke="#fff" stroke-width="1.8" />
              <path d="M17.5 15.3v4.4M15.3 17.5h4.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </span>
          <p class="home-hero__text">{{ t('home.hero.pointCreate') }}</p>
        </li>
        <li class="home-hero__point">
          <span class="home-hero__icon home-hero__icon--green" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="#fff">
              <rect x="3.5" y="13" width="4.5" height="8" rx="2" />
              <rect x="9.75" y="8.5" width="4.5" height="12.5" rx="2" />
              <rect x="16" y="3" width="4.5" height="18" rx="2" />
            </svg>
          </span>
          <p class="home-hero__text">{{ t('home.hero.pointGrading') }}</p>
        </li>
        <li class="home-hero__point">
          <span class="home-hero__icon home-hero__icon--orange" aria-hidden="true">
            <svg viewBox="460 174 268 346" fill="#fff">
              <path fill-rule="evenodd" d="M573.6 287.6c-61.3 11.1-109.1 69.8-102.8 126.1 6.4 56.1 50.3 95 110.7 98.1 35.7 1.9 65.1-5.1 84.8-20.2 5.8-4.4 5.7-4.4 5.7-0.1 0 10.1 3.2 11.5 26.9 11.5 18.5-0 18.9-0 21.4-2.4 1.4-1.3 2.9-3.5 3.2-4.8 0.3-1.3 0.4-26.2 0.2-55.3-0.4-59-0.3-57.8-7.7-76.2-15.2-37.9-55.1-69.4-97.4-76.8-11-1.9-34.2-1.9-45 0.1zm47.6 50.8c24.2 6.2 40.8 20.7 48.3 42.3 11.7 33.6-0.9 66.7-31.1 81.4-22.6 11.1-61.7 11-84.3-0.2-38.4-19-46.8-73.6-16.2-104.7 19-19.2 52.2-26.7 83.3-18.8z" />
              <path d="M584.5 186.4c-18 7.5-26.3 29.4-17.7 46.9 3.8 7.6 11 14.7 17.7 17.3l4.5 1.7 0 16.8 0 16.9 8-0 8-0 0-17c0-15.4 0.2-17.1 1.8-17.6 8.5-2.7 17.8-10.7 21.3-18.7 5.4-11.9 2.5-28.5-6.6-38.5-8.5-9.5-24.7-12.9-37-7.8z" />
              <rect x="550" y="376" width="30" height="64" rx="15" />
              <rect x="614" y="376" width="30" height="64" rx="15" />
            </svg>
          </span>
          <p class="home-hero__text">
            <button
              type="button"
              class="home-hero__nat-trigger"
              @click="openAssistant"
              @mouseenter="highlightLauncher(true)"
              @mouseleave="highlightLauncher(false)"
              @focus="highlightLauncher(true)"
              @blur="highlightLauncher(false)"
            >{{ t('home.hero.pointNatAction') }}</button>{{ t('home.hero.pointNatRest') }}
          </p>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount } from 'vue'
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { PcbGlow, TEACHER_PATHS, useNatAssistantControl } from '@/shared'
import { NAT_SCENE_LOADERS } from '@/shared/nat'

const NatExplorer = defineAsyncComponent(NAT_SCENE_LOADERS.explorer)

const { t } = useI18n()
const localePath = useLocalePath()
const { openAssistant, highlightLauncher } = useNatAssistantControl()

onBeforeUnmount(() => {
  highlightLauncher(false)
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.home-hero {
  overflow-x: clip;
  padding: 32px var(--gutter) 48px;
  @include board-zones(radial-gradient(ellipse 75% 65% at 100% 0%, #000 0%, transparent 100%));

  background: var(--color-white);

  @include tablet {
    padding: 40px var(--gutter) 64px;
  }

  @include desktop {
    padding: 56px var(--gutter) 80px;
  }
}

.home-hero__inner {
  @include container;

  @include tablet {
    display: grid;
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    column-gap: 32px;
    row-gap: 20px;
    align-items: center;
  }

  @include desktop {
    column-gap: 48px;
    row-gap: 28px;
  }
}

.home-hero__title {
  margin: 0 0 24px;
  font-family: var(--font-display);
  font-size: var(--text-4xl);
  font-weight: 700;
  line-height: 1.15;

  @include tablet {
    grid-column: 1;
    margin-bottom: 4px;
  }

  @include desktop {
    font-size: var(--text-6xl);
  }
}

.home-hero__title-mark {
  position: relative;
  display: inline-block;
}

.home-hero__title-wave {
  position: absolute;
  bottom: -12px;
  left: 0;
  overflow: visible;
  width: 100%;
  height: 12px;
  fill: none;
  stroke: var(--color-orange);
  stroke-width: 4.5px;
  stroke-linecap: round;
}

.home-hero__points {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    grid-row: 2;
    grid-column: 1;
  }

  @include desktop {
    gap: 18px;
    max-width: 540px;
  }
}

.home-hero__point {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.home-hero__icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin-top: 4px;
  border-radius: var(--radius-s);
  background: linear-gradient(135deg, var(--icon-light), var(--icon-base));

  svg {
    width: 20px;
    height: 20px;
  }
}

.home-hero__icon--blue {
  --icon-light: var(--color-blue-light);
  --icon-base: var(--color-blue);

  color: var(--color-blue);

  svg {
    width: 23px;
    height: 23px;
  }
}

.home-hero__icon--green {
  --icon-light: var(--color-green-light);
  --icon-base: var(--color-green);

  color: var(--color-green);
}

.home-hero__icon--orange {
  --icon-light: var(--color-orange-light);
  --icon-base: var(--color-orange);

  color: var(--color-orange);

  svg {
    width: 24px;
    height: 24px;
  }
}

.home-hero__nat-trigger {
  display: inline;
  padding: 0 2px;
  border: 0;
  border-bottom: 2px dashed var(--color-orange);
  border-radius: 4px 4px 0 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-orange) / 0.16);
      color: var(--color-orange-dark);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
    border-radius: 4px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

.home-hero__text {
  @include body-text;

  @include desktop {
    font-size: var(--text-l);
    line-height: 1.55;
  }
}

.home-hero__actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  margin-bottom: 28px;
  padding: 6px;
  border: 1px solid rgb(var(--rgb-blue) / 0.14);
  border-radius: var(--radius-xl);
  background: rgb(var(--rgb-blue) / 0.08);

  @include tablet {
    grid-column: 1 / -1;
    grid-row: 3;
    flex-direction: row;
    width: fit-content;
    margin-bottom: 0;
    max-width: 100%;
    border-radius: var(--radius-pill);
  }

  @include desktop {
    grid-column: 1;
  }
}

.home-hero__action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 2px solid transparent;
  border-radius: var(--radius-l);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;

  @include tablet {
    width: auto;
    padding: 12px 22px;
    border-radius: var(--radius-pill);
  }

  &:active {
    transform: scale(0.985);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:active {
      transform: none;
    }
  }
}

.home-hero__action--active {
  background: var(--color-orange);
  color: var(--color-white);
  font-weight: 700;
  box-shadow: 0 8px 18px rgb(var(--rgb-orange) / 0.36);

  @media (hover: hover) {
    &:hover {
      box-shadow: 0 10px 22px rgb(var(--rgb-orange) / 0.45);
    }
  }
}

.home-hero__action--inactive {
  background: transparent;
  color: var(--color-text-muted);

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-white) / 0.72);
      color: var(--color-text);
    }
  }
}

.home-hero__nat {
  --nat-unit: 0.34px;

  position: relative;
  display: flex;
  justify-content: center;
  margin-bottom: 18px;

  @include tablet {
    --nat-unit: 0.42px;

    grid-column: 2;
    grid-row: 1 / 3;
    margin-bottom: 0;
  }

  @include desktop {
    --nat-unit: 0.58px;

    grid-row: 1 / 4;
  }
}
</style>
