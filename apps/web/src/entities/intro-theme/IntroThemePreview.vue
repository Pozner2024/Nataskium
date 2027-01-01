<template>
  <!-- Без слота — образец стиля для выбора: картинка темы и мини-обложка в её цветах.
       Со слотом — карточка вопроса на фоне темы (превью заданий в библиотеке и кабинете) -->
  <span
    v-if="!$slots.default"
    class="intro-theme-preview intro-theme-preview--sample"
    :class="[`intro-theme-preview--${tone}`, themeClass, { 'intro-theme-preview--selected': selected }]"
    :style="coverColors"
    aria-hidden="true"
  >
    <!-- loading раньше src: иначе картинка начнёт загружаться сразу -->
    <img v-if="pictured" class="intro-theme-preview__image" loading="lazy" decoding="async" width="402" height="302" :src="THUMBS[theme]" alt="">
    <span class="intro-theme-preview__cover">
      <i class="intro-theme-preview__cover-badge" />
      <i class="intro-theme-preview__cover-title" />
      <i class="intro-theme-preview__cover-button" />
    </span>
    <svg v-if="selected" class="intro-theme-preview__check" viewBox="0 0 24 24" focusable="false"><path d="M7 12.5l3.4 3.4L17 9" /></svg>
  </span>
  <span
    v-else
    class="intro-theme-preview"
    :class="[`intro-theme-preview--${tone}`, themeClass, { 'intro-theme-preview--compact': compact }]"
    aria-hidden="true"
  >
    <span v-if="showBoard" class="intro-theme-preview__pcb" />
    <img v-else class="intro-theme-preview__image" loading="lazy" decoding="async" width="402" height="302" :src="THUMBS[theme]" alt="">
    <span class="intro-theme-preview__card">
      <span v-if="showBoard" class="intro-theme-preview__dots"><i /><i /><i /></span>
      <slot>
        <span class="intro-theme-preview__question" />
        <span class="intro-theme-preview__options"><i /><i /><i /><i /></span>
      </slot>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import beyondThePageThumb from './beyond-the-page/thumb.webp'
import blossomThumb from './blossom/preview.webp'
import butterflyThumb from './butterfly/preview.webp'
import { findTheme, isNataskiumTheme } from './catalog'
import chalkboardThumb from './chalkboard/preview.webp'
import { findCoverPalette } from './coverPalette'
import crystallizationThumb from './crystallization/thumb.webp'
import cubeThumb from './cube/thumb.webp'
import knowledgeEngineThumb from './knowledge-engine/preview.webp'
import matrixThumb from './matrix/thumb.webp'
import mechanicsThumb from './mechanics/thumb.webp'
import nataskiumDayThumb from './nataskium/thumb-day.webp'
import nataskiumNightThumb from './nataskium/thumb-night.webp'
import natureOfLightThumb from './nature-of-light/thumb.webp'
import probabilityDarkThumb from './probability/thumb-dark.webp'
import probabilityLightThumb from './probability/thumb-light.webp'
import sandsOfTimeThumb from './sands-of-time/thumb.webp'
import stereometryThumb from './stereometry/thumb.webp'
import sunnyDeskThumb from './sunny-desk/preview.webp'
import type { IntroThemeKey, IntroThemeTone } from './types'
import universeThumb from './universe/thumb.webp'

const THUMBS: Record<IntroThemeKey, string> = {
  'nataskium-night': nataskiumNightThumb,
  'nataskium-day': nataskiumDayThumb,
  'probability-light': probabilityLightThumb,
  'probability-dark': probabilityDarkThumb,
  stereometry: stereometryThumb,
  mechanics: mechanicsThumb,
  'nature-of-light': natureOfLightThumb,
  universe: universeThumb,
  matrix: matrixThumb,
  cube: cubeThumb,
  'sands-of-time': sandsOfTimeThumb,
  crystallization: crystallizationThumb,
  'beyond-the-page': beyondThePageThumb,
  butterfly: butterflyThumb,
  'sunny-desk': sunnyDeskThumb,
  blossom: blossomThumb,
  'knowledge-engine': knowledgeEngineThumb,
  chalkboard: chalkboardThumb,
}

const { themeKey = null, compact = false, selected = false, pictured = true } = defineProps<{
  tone: IntroThemeTone
  themeKey?: string | null
  compact?: boolean
  selected?: boolean
  // false — картинка образца пока не нужна, место занимает цвет темы
  pictured?: boolean
}>()

const theme = computed(() => findTheme(themeKey).key)
const themeClass = computed(() => `intro-theme-preview--${theme.value}`)
const showBoard = computed(() => isNataskiumTheme(theme.value))
const coverColors = computed(() => {
  const palette = findCoverPalette(theme.value)
  return {
    '--cover-tint': palette.tint,
    '--cover-line': palette.line,
    '--cover-text': palette.text,
    '--cover-badge': palette.badge,
    '--cover-button': palette.button,
  }
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

// Узор мельче, чем в игре: превью маленькое, и крупный узор в нём не читается
$preview-tile-size: 120px;

.intro-theme-preview {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 10px;
  background: var(--preview-bg);

  // Цвета — из сцены Nataskium и палитры игры (NataskiumScene.vue, IntroPlayer.vue)
  &--dark {
    --preview-bg: linear-gradient(180deg, #1a1f45 0%, var(--color-night) 55%, #12162f 100%);
    --preview-pcb-opacity: 0.6;
    --preview-text: rgb(255 255 255 / 0.85);
    --preview-surface: rgb(255 255 255 / 0.12);
    --preview-line: rgb(255 255 255 / 0.5);
    --preview-accent: var(--color-blue-light);
  }

  &--light {
    --preview-bg: linear-gradient(180deg, var(--color-white) 0%, #f7f9fe 60%, #eef2fc 100%);
    --preview-pcb-opacity: 0.22;
    --preview-text: rgb(26 33 64 / 0.75);
    --preview-surface: rgb(255 255 255 / 0.62);
    --preview-line: rgb(26 33 64 / 0.55);
    --preview-accent: var(--color-blue-dark);

    box-shadow: inset 0 0 0 1px rgb(var(--rgb-blue) / 0.2);
  }
}

.intro-theme-preview--beyond-the-page {
  background: #000;

  .intro-theme-preview__card {
    border-color: #ead2ab;
    background: rgb(12 22 37 / 0.94);
  }

  &:has(.intro-theme-preview__question) .intro-theme-preview__card {
    display: none;
  }
}

.intro-theme-preview--chalkboard {
  --slate: 16 43 37;
  --preview-line: #82948a;
  --preview-surface: #183d32;
  --preview-text: #f2f0e8;
  --preview-muted: #d7ddd5;
  --preview-accent: #f2f0e8;

  background: #102b25;

  .intro-theme-preview__card {
    border: 1px solid var(--preview-line);
    background: rgb(var(--slate) / 0.94);
  }
}

.intro-theme-preview--knowledge-engine {
  --preview-line: #a68a54;
  --preview-surface: #292d32;
  --preview-text: #e2e5e8;
  --preview-muted: #b8c0c8;
  --preview-accent: #c6a66b;

  background: #101216;

  .intro-theme-preview__card {
    border: 1px solid var(--preview-line);
    background: #101216;
  }
}

.intro-theme-preview--sunny-desk {
  --preview-line: #5f77b3;
  --preview-surface: #f0f5ff;
  --preview-text: #242a40;
  --preview-muted: #3b4263;
  --preview-accent: #2549c5;

  background: #2f6d8f;

  .intro-theme-preview__card {
    border: 1px solid #ffffff;
    background: rgb(255 254 250 / 0.94);
  }
}

.intro-theme-preview--blossom {
  --preview-line: #a9728a;
  --preview-surface: #fff1f2;
  --preview-text: #3b2430;
  --preview-muted: #5f4050;
  --preview-accent: #a3305c;

  background: #dcc3bb;

  .intro-theme-preview__card {
    border: 1px solid #ffffff;
    background: rgb(255 252 250 / 0.94);
  }
}

.intro-theme-preview--butterfly {
  --preview-line: #8f7f66;
  --preview-surface: #fffdf6;
  --preview-text: #243e30;
  --preview-muted: #5c5a49;
  --preview-accent: #8a4b1f;

  background: #d9a76c;

  .intro-theme-preview__card {
    border: 1px solid rgb(143 127 102 / 0.6);
    background: rgb(255 251 242 / 0.95);
  }

  // Карточка уже: по краям видны бабочки
  &:not(.intro-theme-preview--compact) .intro-theme-preview__card {
    width: 50%;
    height: 54%;
    padding: 5% 6%;
  }
}

.intro-theme-preview--cube {
  background: #020610;

  .intro-theme-preview__card {
    border-color: #ffc65c;
    background: rgb(13 17 28 / 0.92);
  }
}

.intro-theme-preview--sands-of-time {
  --preview-line: rgb(214 178 122 / 0.6);
  --preview-surface: rgb(214 178 122 / 0.14);
  --preview-text: rgb(244 234 216 / 0.88);

  background: #1b1917;

  .intro-theme-preview__card {
    border-color: rgb(214 178 122 / 0.6);
    background: rgb(27 24 21 / 0.86);
  }

  // Карточка сдвинута: слева видны часы, снизу — сооружения из песка
  &:not(.intro-theme-preview--compact) {
    place-items: start end;

    .intro-theme-preview__card {
      width: 62%;
      height: 46%;
      margin: 6% 6% 0 0;
      padding: 5% 6%;
    }
  }
}

.intro-theme-preview--crystallization {
  --preview-line: rgb(186 208 240 / 0.55);
  --preview-surface: rgb(186 208 240 / 0.13);
  --preview-text: rgb(232 240 252 / 0.9);

  background: #0b0f1a;

  .intro-theme-preview__card {
    border-color: rgb(186 208 240 / 0.5);
    background: rgb(12 18 32 / 0.84);
  }

  // Карточка сдвинута: слева виден крупный кристалл
  &:not(.intro-theme-preview--compact) {
    place-items: end;

    .intro-theme-preview__card {
      width: 56%;
      height: 48%;
      margin: 0 5% 5% 0;
      padding: 5% 6%;
    }
  }
}

.intro-theme-preview--matrix {
  background: #020c09;

  .intro-theme-preview__card {
    border-color: #69cbab;
    background: rgb(3 23 19 / 0.87);
  }
}

.intro-theme-preview--universe {
  background: #070e20;

  .intro-theme-preview__card {
    border-color: rgb(185 215 255 / 0.45);
    background: rgb(6 14 35 / 0.7);
  }
}

.intro-theme-preview--probability-dark {
  --preview-accent: var(--color-white);
  --preview-game-bg: rgb(12 13 16 / 0.73);

  background: #101114;
}

.intro-theme-preview--probability-light {
  --preview-accent: #141518;
  --preview-game-bg: rgb(255 255 255 / 0.78);

  background: #f0efef;
}

.intro-theme-preview--probability-dark,
.intro-theme-preview--probability-light {
  .intro-theme-preview__card {
    border-color: var(--preview-line);
    background: var(--preview-game-bg);
  }
}

.intro-theme-preview--stereometry {
  --preview-line: #b5b3ca;
  --preview-surface: var(--color-white);
  --preview-text: #242744;
  --preview-muted: #60617d;
  --preview-accent: #685785;

  background: #fffaf3;

  .intro-theme-preview__card {
    width: 68%;
    height: 62%;
    padding: 6% 7%;
    border: 1.5px solid rgb(var(--rgb-white) / 0.95);
    border-radius: var(--radius-s);
    background: rgb(255 250 243 / 0.94);
    box-shadow: 0 3px 0 #eae2df, 0 8px 18px rgb(var(--rgb-night) / 0.14);
  }

  &.intro-theme-preview--compact .intro-theme-preview__card {
    height: auto;
    max-height: 68%;
  }

  .intro-theme-preview__question {
    align-self: center;
  }

  .intro-theme-preview__options i {
    border-radius: 5px;
    box-shadow: 0 1.5px 0 #e8e5ee;
  }
}

.intro-theme-preview--mechanics {
  --preview-surface: rgb(var(--rgb-white) / 0.1);
  --preview-line: rgb(var(--rgb-white) / 0.4);
  --preview-accent: #ffd6a3;

  background: #15171b;

  .intro-theme-preview__card {
    border: 1px solid rgb(255 226 190 / 0.3);
    background: rgb(20 21 24 / 0.86);
  }
}

.intro-theme-preview--nature-of-light {
  --preview-text: #163149;
  --preview-line: #55778d;
  --preview-surface: rgb(243 251 255 / 0.9);
  --preview-accent: #285878;

  background: #a8c7d9;

  .intro-theme-preview__card {
    border: 1px solid rgb(var(--rgb-white) / 0.9);
    background: rgb(243 251 255 / 0.84);
  }
}

.intro-theme-preview__pcb {
  position: absolute;
  inset: 0;
  opacity: var(--preview-pcb-opacity);
  background: url($board-pattern) 0 0 / #{$preview-tile-size} auto repeat;
  -webkit-mask-image:
    radial-gradient(ellipse 70% 60% at 100% 0%, #000 0%, transparent 100%),
    radial-gradient(ellipse 70% 60% at 0% 100%, #000 0%, transparent 100%);
  mask-image:
    radial-gradient(ellipse 70% 60% at 100% 0%, #000 0%, transparent 100%),
    radial-gradient(ellipse 70% 60% at 0% 100%, #000 0%, transparent 100%);
}

.intro-theme-preview__card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7%;
  width: 72%;
  min-width: 0;
  height: 76%;
  overflow: hidden;
  padding: 6% 7%;
  border: 2px solid var(--color-blue);
  border-radius: 10px;
}

.intro-theme-preview__dots {
  display: flex;
  gap: 3px;

  i {
    width: 4px;
    height: 4px;
    border-radius: 50%;

    &:nth-child(1) {
      background: var(--color-green);
    }

    &:nth-child(2) {
      background: var(--color-orange);
    }

    &:nth-child(3) {
      background: var(--color-blue);
    }
  }
}

.intro-theme-preview__question {
  width: 70%;
  height: 9%;
  border-radius: 999px;
  background: var(--preview-text);
}

.intro-theme-preview__options {
  display: grid;
  flex: 1;
  grid-template-columns: 1fr 1fr;
  gap: 8%;

  i {
    border: 1.5px solid var(--preview-line);
    border-radius: 4px;
    background: var(--preview-surface);
  }
}

.intro-theme-preview__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.intro-theme-preview--sample {
  border-radius: var(--radius-s);
  background: rgb(var(--cover-tint));
  box-shadow: var(--preview-ring, 0 0 0 1px rgb(var(--rgb-text) / 0.14));
  transition: box-shadow 0.2s ease;

  &.intro-theme-preview--selected {
    box-shadow:
      0 0 0 3px var(--color-white),
      0 0 0 6px var(--color-blue);
  }
}

.intro-theme-preview__cover {
  position: absolute;
  bottom: 9%;
  left: 7%;
  display: grid;
  gap: 5px;
  width: 46%;
  padding: 7px;
  border: 1.5px solid var(--cover-line);
  border-radius: var(--radius-xs);
  background: rgb(var(--cover-tint) / 0.82);

  i {
    height: 5px;
    border-radius: var(--radius-pill);
  }
}

.intro-theme-preview__cover-badge {
  width: 38%;
  background: var(--cover-badge);
}

.intro-theme-preview__cover-title {
  width: 82%;
  background: var(--cover-text);
}

.intro-theme-preview__cover i.intro-theme-preview__cover-button {
  height: 9px;
  background: var(--cover-button);
}

// Внизу справа: вверху отметка закрыла бы слово Nataskium
.intro-theme-preview__check {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--color-blue-action);
  box-shadow: 0 0 0 2px var(--color-white);
  fill: none;
  stroke: var(--color-white);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (prefers-reduced-motion: reduce) {
  .intro-theme-preview--sample {
    transition: none;
  }
}
</style>
