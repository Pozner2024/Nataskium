<template>
  <div class="intro-player__console" :class="{ 'intro-player__console--scrim': !introTheme }" :style="colors">
    <p class="intro-player__type">{{ typeLabel }}</p>
    <h1
      class="intro-player__title"
      :class="{ 'intro-player__title--long': title.length > LONG_TITLE_LENGTH }"
      :style="{ '--title-word-units': titleWordUnits }"
    >{{ title }}</h1>
    <p class="intro-player__hint">{{ hint }}</p>
    <button type="button" class="intro-player__start-button" @click="emit('start')">
      {{ startLabel }}
      <svg class="intro-player__start-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 12h16m-6-6 6 6-6 6" />
      </svg>
    </button>
    <button v-if="hasRules" type="button" class="intro-player__rules-link" @click="emit('rules')">
      {{ rulesLabel }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { findCoverPalette } from '@/entities/intro-theme'

// Карточка обложки (ADR 0033): каркас один для всех тем, тема меняет только цвета
const props = defineProps<{
  introTheme: string | null
  typeLabel: string
  title: string
  hint: string
  startLabel: string
  rulesLabel: string
  hasRules: boolean
}>()

const emit = defineEmits<{ start: []; rules: [] }>()

const LONG_TITLE_LENGTH = 50
const TITLE_GLYPH_WIDTH_FACTOR = 1.05

const colors = computed(() => {
  const palette = findCoverPalette(props.introTheme)
  return {
    '--cover-tint': palette.tint,
    '--cover-line': palette.line,
    '--cover-text': palette.text,
    '--cover-muted': palette.muted,
    '--cover-badge': palette.badge,
    '--cover-badge-text': palette.badgeText,
    '--cover-button': palette.button,
    '--cover-button-text': palette.buttonText,
  }
})

const titleWordUnits = computed(() => Math.max(
  1, ...props.title.split(/\s+/u).map(word => Array.from(word).length * TITLE_GLYPH_WIDTH_FACTOR),
))
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.intro-player__console {
  --cover-density: 0.6;

  container-type: inline-size;
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  margin: auto 0;
  padding: 20px 20px 16px;
  border: 2px solid var(--cover-line);
  border-radius: var(--radius-xl);
  background: rgb(var(--cover-tint) / var(--cover-density));
  backdrop-filter: blur(3px);
  box-shadow: 0 16px 44px rgb(0 0 0 / 0.28);
  color: var(--cover-text);

  @include tablet {
    max-width: 560px;
    margin: auto;
    padding: 24px 28px 20px;
  }

  @include desktop {
    max-width: 760px;
    padding: 36px 44px 24px;
  }

  // Справа от карточки — «Пропустить» и кнопка полного экрана
  @include phone-landscape {
    max-width: min(460px, calc(100% - 250px));
    margin-left: 0;
    padding: 10px 20px;
  }

  // Кадр ролика заранее не известен, поэтому подложка плотнее
  &--scrim {
    --cover-density: 0.85;
  }
}

.intro-player__type {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  margin: 0;
  padding: 0 16px;
  border-radius: var(--radius-pill);
  background: var(--cover-badge);
  color: var(--cover-badge-text);
  font-family: var(--font-body);
  font-size: var(--text-m);
  font-weight: 700;

  @include desktop {
    font-size: var(--text-l);
  }

  @include phone-landscape {
    min-height: 30px;
    font-size: var(--text-s);
  }
}

.intro-player__title {
  --title-target-size: var(--text-3xl);

  margin: 14px 0 0;
  max-width: 100%;
  color: inherit;
  font-family: var(--font-display);
  font-size: max(18px, min(var(--title-target-size), calc(100cqi / var(--title-word-units))));
  hyphens: manual;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;

  @include desktop {
    // В невысоком окне название мельче, иначе «Начать» уходит за нижний край
    --title-target-size: min(var(--text-6xl), 6vh);

    margin-top: 20px;
  }

  @include phone-landscape {
    --title-target-size: var(--text-xl);

    margin-top: 10px;
  }

  &--long {
    --title-target-size: var(--text-xl);

    @include desktop {
      --title-target-size: var(--text-4xl);
    }
  }
}

.intro-player__hint {
  margin: 10px 0 20px;
  color: var(--cover-muted);
  font-family: var(--font-body);
  font-size: var(--text-l);
  line-height: 1.4;

  @include desktop {
    margin: 14px 0 28px;
    font-size: var(--text-2xl);
  }

  @include phone-landscape {
    margin-bottom: 10px;
  }
}

.intro-player__start-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  min-height: 64px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-m);
  background: var(--cover-button);
  color: var(--cover-button-text);
  font-family: var(--font-body);
  font-size: var(--text-xl);
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;

  @media (hover: hover) {
    &:hover {
      box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentcolor 8%, transparent);
    }
  }

  &:active {
    box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentcolor 14%, transparent);
    transform: scale(0.99);
  }

  &:focus-visible {
    outline: 4px solid var(--g-focus);
    outline-offset: 3px;
  }

  @include desktop {
    min-height: 72px;
    font-size: var(--text-2xl);
  }

  @include phone-landscape {
    min-height: 52px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:active {
      transform: none;
    }
  }
}

.intro-player__start-arrow {
  width: 24px;
  height: 24px;
  flex: none;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

// «Как играть» — тихая ссылка под «Начать»
.intro-player__rules-link {
  align-self: center;
  min-height: 44px;
  margin-top: 4px;
  padding: 8px 16px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;

  @include desktop {
    font-size: var(--text-l);
  }

  @media (hover: hover) {
    &:hover {
      opacity: 0.78;
    }
  }

  &:active {
    opacity: 0.65;
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
    border-radius: var(--radius-s);
  }
}
</style>
