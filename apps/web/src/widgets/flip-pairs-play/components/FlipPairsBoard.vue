<template>
  <div class="flip-pairs-board">
    <PlayTimerPortal v-if="store.timer.mode !== 'none'">
      <PlayTimer :mode="store.timer.mode" />
    </PlayTimerPortal>

    <p class="flip-pairs-board__sr-only" aria-live="polite">
      {{ announcementText }}
    </p>

    <div
      ref="gridRef"
      class="flip-pairs-board__grid"
      :class="[
        `flip-pairs-board__grid--cols-${gridLayout.desktop}`,
        {
          'flip-pairs-board__grid--layout-16': store.cards.length === 16,
          'flip-pairs-board__grid--layout-20': store.cards.length === 20,
          'flip-pairs-board__grid--locked': store.isLocked,
        },
      ]"
      :style="{
        '--cols-mobile': gridLayout.mobile,
        '--cols-desktop': gridLayout.desktop,
        '--rows-desktop': gridLayout.desktopRows,
      }"
      role="group"
      tabindex="-1"
      :aria-label="t('flipPairsPlay.boardLabel')"
    >
      <button
        v-for="(card, index) in store.cards"
        :key="index"
        :ref="(el) => setCardRef(index, el)"
        class="flip-pairs-board__card"
        :class="{
          'flip-pairs-board__card--open': store.isCardOpen(index),
          'flip-pairs-board__card--just-matched': store.isCardJustMatched(index),
          'flip-pairs-board__card--matched': store.isCardMatched(index),
          'flip-pairs-board__card--mismatch': isCardMismatch(index),
        }"
        type="button"
        :tabindex="store.isCardMatched(index) ? -1 : undefined"
        :aria-hidden="store.isCardMatched(index) || undefined"
        :aria-pressed="store.isCardOpen(index)"
        :aria-label="cardAriaLabel(index, card.text, card.imageUrl !== null)"
        :disabled="store.isCardMatched(index)"
        @click="store.flipCard(index)"
      >
        <span class="flip-pairs-board__inner">
          <span class="flip-pairs-board__face flip-pairs-board__face--back" aria-hidden="true">
            <svg class="flip-pairs-board__back-circuit" viewBox="0 0 64 64" focusable="false">
              <path d="M12 20h10l4 4M52 44H42l-4-4M44 12v10l-4 4M20 52V42l4-4" />
              <rect x="24" y="24" width="16" height="16" rx="4" />
              <circle class="flip-pairs-board__back-node" cx="12" cy="20" r="2.2" />
              <circle class="flip-pairs-board__back-node" cx="52" cy="44" r="2.2" />
              <circle class="flip-pairs-board__back-node" cx="44" cy="12" r="2.2" />
              <circle class="flip-pairs-board__back-node" cx="20" cy="52" r="2.2" />
            </svg>
          </span>

          <span
            class="flip-pairs-board__face flip-pairs-board__face--front"
            :class="{
              'flip-pairs-board__face--image-only': card.imageUrl !== null && !card.text,
              'flip-pairs-board__face--both': card.imageUrl !== null && Boolean(card.text),
            }"
          >
            <span v-if="store.isCardJustMatched(index)" class="flip-pairs-board__badge" aria-hidden="true">
              <svg viewBox="0 0 16 16" focusable="false">
                <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
              </svg>
            </span>

            <span v-if="card.imageUrl && !brokenImages[index]" class="flip-pairs-board__media">
              <img
                class="flip-pairs-board__img"
                :src="card.imageUrl"
                alt=""
                draggable="false"
                @error="markImageBroken(index)"
              >
            </span>
            <span
              v-else-if="(card.imageUrl && brokenImages[index]) || (!card.imageUrl && !card.text)"
              class="flip-pairs-board__image-fallback"
            >
              {{ t('play.imageFailed') }}
            </span>
            <span v-if="card.text" class="flip-pairs-board__text">{{ card.text }}</span>
          </span>
        </span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { type ComponentPublicInstance, computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { PlayTimer, PlayTimerPortal } from '@/features/play-session'
import { useFlipPairsPlayStore } from '../store'

const { t } = useI18n()
const store = useFlipPairsPlayStore()

const gridRef = ref<HTMLElement | null>(null)
const cardRefs: (HTMLButtonElement | null)[] = []
const brokenImages = ref<Record<number, boolean>>({})

function setCardRef(index: number, el: Element | ComponentPublicInstance | null): void {
  cardRefs[index] = el instanceof HTMLButtonElement ? el : null
}

function markImageBroken(index: number): void {
  brokenImages.value = { ...brokenImages.value, [index]: true }
}

watch(
  () => store.cards,
  () => {
    brokenImages.value = {}
    cardRefs.length = store.cards.length
  },
)

watch(
  () => store.matchedPairIds.length,
  () => {
    if (typeof document === 'undefined') return
    const active = document.activeElement
    const activeIndex = cardRefs.findIndex((button) => button !== null && button === active)
    if (activeIndex === -1 || !store.isCardMatched(activeIndex)) return
    const nextButton = cardRefs.find((button, idx) => button !== null && !store.isCardMatched(idx))
    if (nextButton) {
      nextButton.focus()
    } else {
      gridRef.value?.focus()
    }
  },
  { flush: 'sync' },
)

const gridLayout = computed<{ mobile: number; desktop: number; desktopRows: number }>(() => {
  const count = store.cards.length
  if (count <= 4) return { mobile: 2, desktop: 2, desktopRows: 2 }
  if (count === 6) return { mobile: 2, desktop: 3, desktopRows: 2 }
  if (count === 8) return { mobile: 2, desktop: 4, desktopRows: 2 }
  if (count === 10) return { mobile: 2, desktop: 5, desktopRows: 2 }
  if (count === 12) return { mobile: 3, desktop: 4, desktopRows: 3 }
  if (count === 14) return { mobile: 3, desktop: 5, desktopRows: 3 }
  if (count === 16) return { mobile: 3, desktop: 6, desktopRows: 3 }
  if (count === 18) return { mobile: 3, desktop: 6, desktopRows: 3 }
  if (count === 20) return { mobile: 3, desktop: 8, desktopRows: 3 }
  return { mobile: 3, desktop: 6, desktopRows: 4 }
})

const announcementText = computed(() => {
  if (store.lastAnnouncement === 'matched') return t('flipPairsPlay.matched')
  if (store.lastAnnouncement === 'mismatch') return t('flipPairsPlay.mismatch')
  return ''
})

function isCardMismatch(index: number): boolean {
  return store.isLocked && store.lastAnnouncement === 'mismatch' && store.openIndexes.includes(index)
}

function cardAriaLabel(index: number, text: string, hasImage: boolean): string {
  const n = index + 1
  if (!store.isCardOpen(index)) return t('flipPairsPlay.cardClosed', { n })
  if (text) return t('flipPairsPlay.cardOpenText', { n, text })
  return hasImage ? t('flipPairsPlay.cardOpenImage', { n }) : t('flipPairsPlay.cardClosed', { n })
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.flip-pairs-board {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.flip-pairs-board__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.flip-pairs-board__grid {
  display: grid;
  grid-template-columns: repeat(var(--cols-mobile), minmax(0, 1fr));
  align-content: center;
  gap: 8px;
  width: 100%;
  margin: auto;
  padding-bottom: 4px;

  &:focus {
    outline: none;
  }

  @include tablet {
    grid-template-columns: repeat(var(--cols-desktop), minmax(0, 1fr));
    gap: 10px;
    max-width: min(100%, calc((100vh - var(--header-height) - 220px) * var(--cols-desktop) / var(--rows-desktop)));
    max-width: min(100%, calc((100dvh - var(--header-height) - 220px) * var(--cols-desktop) / var(--rows-desktop)));
  }

  @include desktop {
    gap: 12px;
  }
}

.flip-pairs-board__grid--locked .flip-pairs-board__card:not(.flip-pairs-board__card--open) {
  cursor: default;

  @media (hover: hover) {
    &:hover {
      transform: none;
    }
  }
}

.flip-pairs-board__grid--layout-20 {
  @include tablet {
    @for $i from 1 through 6 {
      .flip-pairs-board__card:nth-child(#{$i}) { grid-column: #{$i + 1}; grid-row: 1; }
    }

    @for $i from 7 through 14 {
      .flip-pairs-board__card:nth-child(#{$i}) { grid-column: #{$i - 6}; grid-row: 2; }
    }

    @for $i from 15 through 20 {
      .flip-pairs-board__card:nth-child(#{$i}) { grid-column: #{$i - 13}; grid-row: 3; }
    }
  }
}

.flip-pairs-board__grid--layout-16 {
  @include tablet {
    grid-template-rows: repeat(6, 1fr);

    .flip-pairs-board__card:nth-child(1) { grid-column: 2; grid-row: 1 / span 2; }
    .flip-pairs-board__card:nth-child(2) { grid-column: 3; grid-row: 1 / span 2; }
    .flip-pairs-board__card:nth-child(3) { grid-column: 4; grid-row: 1 / span 2; }
    .flip-pairs-board__card:nth-child(4) { grid-column: 5; grid-row: 1 / span 2; }
    .flip-pairs-board__card:nth-child(5) { grid-column: 1; grid-row: 2 / span 2; }
    .flip-pairs-board__card:nth-child(6) { grid-column: 2; grid-row: 3 / span 2; }
    .flip-pairs-board__card:nth-child(7) { grid-column: 3; grid-row: 3 / span 2; }
    .flip-pairs-board__card:nth-child(8) { grid-column: 4; grid-row: 3 / span 2; }
    .flip-pairs-board__card:nth-child(9) { grid-column: 5; grid-row: 3 / span 2; }
    .flip-pairs-board__card:nth-child(10) { grid-column: 6; grid-row: 2 / span 2; }
    .flip-pairs-board__card:nth-child(11) { grid-column: 1; grid-row: 4 / span 2; }
    .flip-pairs-board__card:nth-child(12) { grid-column: 2; grid-row: 5 / span 2; }
    .flip-pairs-board__card:nth-child(13) { grid-column: 3; grid-row: 5 / span 2; }
    .flip-pairs-board__card:nth-child(14) { grid-column: 4; grid-row: 5 / span 2; }
    .flip-pairs-board__card:nth-child(15) { grid-column: 5; grid-row: 5 / span 2; }
    .flip-pairs-board__card:nth-child(16) { grid-column: 6; grid-row: 4 / span 2; }
  }
}

.flip-pairs-board__card {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1 / 1;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
  perspective: 900px;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.25s ease,
    opacity 0.28s ease;

  @include tablet {
    border-radius: 16px;
  }

  @media (hover: hover) {
    &:hover:not(:disabled, .flip-pairs-board__card--open) {
      transform: translateY(-2px);

      .flip-pairs-board__face--back {
        border-color: var(--g-accent);
        background: var(--g-surface-hover);
      }

      .flip-pairs-board__back-circuit {
        opacity: 0.92;
      }
    }
  }

  &:active:not(:disabled, .flip-pairs-board__card--open) {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 3px;
  }

  &:disabled {
    cursor: default;
  }
}

.flip-pairs-board__card--matched {
  opacity: 0;
  transform: scale(0.84);
  pointer-events: none;
}

.flip-pairs-board__card--mismatch {
  animation: flip-pairs-shake 0.3s ease 0.24s;
}

.flip-pairs-board__inner {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);

  .flip-pairs-board__card--open & {
    transform: rotateY(180deg);
  }
}

.flip-pairs-board__face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px;
  overflow: hidden;
  border-radius: 14px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;

  @include tablet {
    padding: 12px;
    border-radius: 16px;
  }
}

.flip-pairs-board__face--back {
  border: 1.5px solid var(--g-line);
  background: var(--g-accent-soft);
  backdrop-filter: blur(8px);
  box-shadow: 0 2px 10px rgb(var(--rgb-night) / 0.08);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.flip-pairs-board__back-circuit {
  width: 56%;
  max-width: 72px;
  height: auto;
  fill: none;
  stroke: var(--g-accent);
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.58;
  transition: opacity 0.2s ease;
}

.flip-pairs-board__back-node {
  fill: var(--g-accent);
  stroke: none;
}

.flip-pairs-board__face--front {
  border: 1.5px solid var(--g-accent);
  background: var(--color-white);
  color: var(--color-text);
  box-shadow: 0 4px 14px rgb(var(--rgb-night) / 0.12);
  transform: rotateY(180deg);
  text-align: center;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease;

  .flip-pairs-board__card--mismatch & {
    border-color: var(--color-orange);
    background:
      linear-gradient(rgb(var(--rgb-orange) / 0.08), rgb(var(--rgb-orange) / 0.08)),
      var(--color-white);
  }

  .flip-pairs-board__card--just-matched & {
    border-color: rgb(var(--rgb-green) / 0.55);
    background:
      linear-gradient(rgb(var(--rgb-green) / 0.08), rgb(var(--rgb-green) / 0.08)),
      var(--color-white);
    box-shadow: 0 1px 4px rgb(var(--rgb-night) / 0.06);
  }
}

.flip-pairs-board__face--image-only {
  padding: 6px;

  @include tablet {
    padding: 8px;
  }
}

.flip-pairs-board__face--both {
  justify-content: space-between;
  gap: 6px;
  padding: 6px 6px 8px;

  @include tablet {
    gap: 8px;
    padding: 10px 10px 10px;
  }
}

.flip-pairs-board__badge {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--color-green);
  color: var(--color-white);
  box-shadow: 0 2px 6px rgb(var(--rgb-green) / 0.35);

  @include tablet {
    top: 8px;
    right: 8px;
    width: 26px;
    height: 26px;
  }

  svg {
    width: 13px;
    height: 13px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;

    @include tablet {
      width: 15px;
      height: 15px;
    }
  }
}

.flip-pairs-board__media {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: 10px;

  .flip-pairs-board__card--matched & {
    opacity: 0.8;
  }
}

.flip-pairs-board__img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  border-radius: 8px;
  object-fit: contain;
}

.flip-pairs-board__image-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
}

.flip-pairs-board__text {
  display: -webkit-box;
  width: 100%;
  overflow: hidden;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.22;
  overflow-wrap: break-word;
  text-wrap: balance;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;

  @include tablet {
    font-size: 18px;
  }

  @include desktop {
    font-size: 20px;
  }

  .flip-pairs-board__card--matched & {
    opacity: 0.8;
  }

  .flip-pairs-board__grid--cols-2 & {
    font-size: 20px;

    @include tablet {
      font-size: 26px;
    }
  }

  .flip-pairs-board__grid--cols-3 & {
    font-size: 17px;

    @include tablet {
      font-size: 22px;
    }
  }

  .flip-pairs-board__face--both & {
    flex: none;
    font-size: 12px;
    -webkit-line-clamp: 2;
    line-clamp: 2;

    @include tablet {
      font-size: 15px;
    }
  }
}

@keyframes flip-pairs-shake {
  0%,
  100% {
    transform: translateX(0);
  }

  25% {
    transform: translateX(-4px);
  }

  75% {
    transform: translateX(4px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .flip-pairs-board__card,
  .flip-pairs-board__inner,
  .flip-pairs-board__face--back,
  .flip-pairs-board__face--front,
  .flip-pairs-board__back-circuit {
    transition: none;
  }

  .flip-pairs-board__card:active:not(:disabled, .flip-pairs-board__card--open) {
    transform: none;
  }

  .flip-pairs-board__card--mismatch {
    animation: none;
  }
}
</style>
