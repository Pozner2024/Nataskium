<template>
  <section class="home-hero" aria-labelledby="home-hero-title" data-pcb>
    <PcbGlow />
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

    <div class="home-hero__nat">
      <NatStudy />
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
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 17.5h6M10 21h4" />
            <path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.5.4.8.9.8 1.5v1.7h6v-1.7c0-.6.3-1.1.8-1.5A6.5 6.5 0 0 0 12 2.5Z" />
          </svg>
        </span>
        <p class="home-hero__text">{{ t('home.hero.pointNat') }}</p>
      </li>
    </ul>

    <div class="home-hero__actions">
      <NuxtLink class="home-hero__action home-hero__action--active" :to="localePath(TEACHER_PATHS.create)">
        {{ t('home.hero.cta') }}
      </NuxtLink>

      <NuxtLink class="home-hero__action home-hero__action--inactive" :to="localePath(TEACHER_PATHS.ai)">
        {{ t('home.hero.ctaAi') }}
      </NuxtLink>
    </div>
  </section>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import { useI18n, useLocalePath } from '#imports'
import { NatStudy, PcbGlow, TEACHER_PATHS } from '@/shared'

const { t } = useI18n()
const localePath = useLocalePath()
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.home-hero {
  overflow-x: clip;
  padding: 32px var(--gutter) 48px;
  @include board-zones(radial-gradient(ellipse 75% 65% at 100% 0%, #000 0%, transparent 100%));

  background: var(--color-white);
}

.home-hero__title {
  margin: 0 0 24px;
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 700;
  line-height: 1.15;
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
  margin: 0 0 28px;
  padding: 0;
  list-style: none;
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
  border-radius: 10px;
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
}

.home-hero__text {
  @include body-text;
}

.home-hero__actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 6px;
  border: 1px solid rgb(var(--rgb-blue) / 0.14);
  border-radius: 26px;
  background: rgb(var(--rgb-blue) / 0.08);
}

.home-hero__action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 2px solid transparent;
  border-radius: 20px;
  font: inherit;
  font-size: 16px;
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
  border-color: var(--color-blue);
  background: var(--color-white);
  color: var(--color-text);
  box-shadow: 0 4px 12px rgb(var(--rgb-blue) / 0.14);

  @media (hover: hover) {
    &:hover {
      border-color: var(--color-blue-dark);
      box-shadow: 0 6px 16px rgb(var(--rgb-blue) / 0.22);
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
}
</style>
