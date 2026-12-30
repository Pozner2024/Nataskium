<template>
  <!-- Кусочек экрана вопроса в стиле: фон, узор платы, карточка с рамкой, вопрос и четыре ответа.
       Слот заменяет полоски вопроса и ответов настоящим содержимым (превью в библиотеке) -->
  <span
    class="intro-theme-preview"
    :class="[
      `intro-theme-preview--${tone}`,
      {
        'intro-theme-preview--probability': isProbabilityTheme(themeKey),
        'intro-theme-preview--schematic': isProbabilityTheme(themeKey) && !$slots.default,
        'intro-theme-preview--stereometry': themeKey === 'stereometry',
        'intro-theme-preview--mechanics': themeKey === 'mechanics',
        'intro-theme-preview--nature-of-light': themeKey === 'nature-of-light',
        'intro-theme-preview--beyond-the-page': themeKey === 'beyond-the-page',
        'intro-theme-preview--butterfly': themeKey === 'butterfly',
        'intro-theme-preview--sunny-desk': themeKey === 'sunny-desk',
        'intro-theme-preview--knowledge-engine': themeKey === 'knowledge-engine',
        'intro-theme-preview--cube': themeKey === 'cube',
        'intro-theme-preview--sands-of-time': themeKey === 'sands-of-time',
        'intro-theme-preview--crystallization': themeKey === 'crystallization',
        'intro-theme-preview--matrix': themeKey === 'matrix',
        'intro-theme-preview--universe': themeKey === 'universe',
        'intro-theme-preview--compact': compact,
      },
    ]"
    aria-hidden="true"
  >
    <span v-if="showBoard" class="intro-theme-preview__pcb" />
    <span v-if="themeKey !== 'knowledge-engine' || $slots.default" class="intro-theme-preview__card">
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
import { isNataskiumTheme, isProbabilityTheme } from './catalog'
import type { IntroThemeTone } from './types'

const { themeKey = null, compact = false } = defineProps<{
  tone: IntroThemeTone
  themeKey?: string | null
  compact?: boolean
}>()
const showBoard = computed(() => isNataskiumTheme(themeKey))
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
  background: #000 url('./beyond-the-page/cover.webp') center / contain no-repeat;

  .intro-theme-preview__card {
    border-color: #ead2ab;
    background: rgb(12 22 37 / 0.94);
  }

  &:has(.intro-theme-preview__question) .intro-theme-preview__card {
    display: none;
  }
}

.intro-theme-preview--knowledge-engine {
  --preview-line: #a68a54;
  --preview-surface: #292d32;
  --preview-text: #e2e5e8;
  --preview-muted: #b8c0c8;
  --preview-accent: #c6a66b;

  background: #101216 url('./knowledge-engine/preview.webp') center / cover no-repeat;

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

  background: #2f6d8f url('./sunny-desk/preview.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border: 1px solid #ffffff;
    background: rgb(255 254 250 / 0.94);
  }
}

.intro-theme-preview--butterfly {
  --preview-line: #8f7f66;
  --preview-surface: #fffdf6;
  --preview-text: #243e30;
  --preview-muted: #5c5a49;
  --preview-accent: #8a4b1f;

  background: #d9a76c url('./butterfly/preview.webp') center / cover no-repeat;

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
  background: #020610 url('./cube/game-bg.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border-color: #ffc65c;
    background: rgb(13 17 28 / 0.92);
  }
}

.intro-theme-preview--sands-of-time {
  --preview-line: rgb(214 178 122 / 0.6);
  --preview-surface: rgb(214 178 122 / 0.14);
  --preview-text: rgb(244 234 216 / 0.88);

  background: #1b1917 url('./sands-of-time/preview.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border-color: rgb(214 178 122 / 0.6);
    background: rgb(27 24 21 / 0.86);
  }

  // Карточка сдвинута: слева видны часы, снизу — сооружения из песка
  &:not(.intro-theme-preview--compact) {
    place-items: start end;
    background-position: 44% 0;
    background-size: auto 112%;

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

  background: #0b0f1a url('./crystallization/preview.webp') center / cover no-repeat;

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
  background: #020c09 url('./matrix/poster.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border-color: #69cbab;
    background: rgb(3 23 19 / 0.87);
  }
}

.intro-theme-preview--universe {
  background: #070e20 url('./universe/landscape.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border-color: rgb(185 215 255 / 0.45);
    background: rgb(6 14 35 / 0.7);
  }
}

.intro-theme-preview--probability {
  &.intro-theme-preview--dark {
    --preview-accent: var(--color-white);
    --preview-game-bg: rgb(12 13 16 / 0.73);

    background: #101114 url('./probability/posters/dark.webp') center / cover no-repeat;
  }

  &.intro-theme-preview--light {
    --preview-accent: #141518;
    --preview-game-bg: rgb(255 255 255 / 0.78);

    background: #f0efef url('./probability/posters/light.webp') center / cover no-repeat;
  }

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

  background: #fffaf3 url('./stereometry/poster.webp') center 65% / cover no-repeat;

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

  background: #15171b url('./mechanics/poster.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border: 1px solid rgb(255 226 190 / 0.3);
    background: rgb(20 21 24 / 0.86);
  }
}

.intro-theme-preview--nature-of-light {
  --preview-line: #a9adb5;
  --preview-accent: #17191d;

  background: #0b0c0e url('./nature-of-light/poster.webp') center / cover no-repeat;

  .intro-theme-preview__card {
    border: 1px solid rgb(var(--rgb-white) / 0.9);
    background: rgb(248 249 250 / 0.94);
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
.intro-theme-preview--schematic {
  aspect-ratio: 16 / 9;

  .intro-theme-preview__card {
    gap: 9%;
    width: 52%;
    height: 53%;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  .intro-theme-preview__question {
    width: 67%;
    height: 10%;
  }

  .intro-theme-preview__options {
    gap: 12% 7%;

    i {
      background: transparent;
    }
  }
}
</style>
