<template>
  <div ref="boardRef" class="flip-pairs-board">
    <PlayTimerPortal v-if="store.timer.mode !== 'none'">
      <PlayTimer :mode="store.timer.mode" />
    </PlayTimerPortal>

    <p class="flip-pairs-board__sr-only" aria-live="polite">
      {{ announcementText }}
    </p>

    <EntranceCard
      items=".flip-pairs-board__card"
      @entering="store.holdClock()"
      @landed="onLanded"
    >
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
      @vue:mounted="startCardFit"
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
        :style="cardFlyStyle(index)"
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
            <NatBadgeIcon class="flip-pairs-board__back-nat" :paused="true" />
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
    </EntranceCard>
  </div>
</template>

<script setup lang="ts">
import { type ComponentPublicInstance, computed, inject, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, PLAYER_SCROLL_KEY, PlayTimer, PlayTimerPortal } from '@/features/play-session'
import { focusInPlace, NatBadgeIcon } from '@/shared'
import { useFlipPairsPlayStore } from '../store'
import { useCardFit } from '../useCardFit'

const FLY_TARGET_SCALE = 1.4
const FLY_MIN_SCALE = 1.08
const FLY_GAP_PX = 14
const FLY_MAX_WIDTH_RATIO = 0.88
const FLY_MAX_HEIGHT_RATIO = 0.65
const FLY_AXIS_EPSILON_PX = 4

interface FlyTarget {
  x: number
  y: number
  scale: number
}

const { t } = useI18n()
const store = useFlipPairsPlayStore()

const scrollContainer = inject(PLAYER_SCROLL_KEY, null)
const boardRef = ref<HTMLElement | null>(null)
const gridRef = ref<HTMLElement | null>(null)
const cardRefs: (HTMLButtonElement | null)[] = []
const brokenImages = ref<Record<number, boolean>>({})
const flyTargets = ref<Record<number, FlyTarget>>({})
const { startCardFit } = useCardFit(boardRef, gridRef, scrollContainer, () => store.cards)

function onLanded(played: boolean): void {
  if (played) store.restartClock()
  focusInPlace(gridRef.value)
}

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
    flyTargets.value = {}
    cardRefs.length = store.cards.length
  },
)

watch(
  () => store.justMatchedPairId,
  (pairId) => {
    if (pairId === null) {
      flyTargets.value = {}
      return
    }
    computeMatchFlyTargets()
  },
  { flush: 'sync' },
)

function computeMatchFlyTargets(): void {
  const boardEl = boardRef.value
  const [firstIndex, secondIndex] = store.openIndexes
  if (!boardEl || firstIndex === undefined || secondIndex === undefined) return
  const firstEl = cardRefs[firstIndex]
  const secondEl = cardRefs[secondIndex]
  if (!firstEl || !secondEl) return

  const boardRect = boardEl.getBoundingClientRect()
  // Длинное поле листается: пара летит в центр видимой его части
  const area = scrollContainer?.value?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }
  const visibleTop = Math.max(boardRect.top, area.top)
  const visibleHeight = Math.min(boardRect.bottom, area.bottom) - visibleTop
  const pair = [
    { index: firstIndex, rect: firstEl.getBoundingClientRect() },
    { index: secondIndex, rect: secondEl.getBoundingClientRect() },
  ].sort((a, b) => {
    if (Math.abs(a.rect.left - b.rect.left) > FLY_AXIS_EPSILON_PX) return a.rect.left - b.rect.left
    return a.rect.top - b.rect.top
  })

  const leftCard = pair[0]
  const rightCard = pair[1]
  if (!leftCard || !rightCard) return

  const cardWidth = Math.max(leftCard.rect.width, rightCard.rect.width, 1)
  const cardHeight = Math.max(leftCard.rect.height, rightCard.rect.height, 1)
  const maxByWidth = (boardRect.width * FLY_MAX_WIDTH_RATIO - FLY_GAP_PX) / (2 * cardWidth)
  const maxByHeight = (visibleHeight * FLY_MAX_HEIGHT_RATIO) / cardHeight
  const scale = Math.max(FLY_MIN_SCALE, Math.min(FLY_TARGET_SCALE, maxByWidth, maxByHeight))

  const centerX = boardRect.left + boardRect.width / 2
  const centerY = visibleTop + visibleHeight / 2
  const halfOffset = (cardWidth * scale + FLY_GAP_PX) / 2

  flyTargets.value = {
    [leftCard.index]: {
      x: centerX - halfOffset - (leftCard.rect.left + leftCard.rect.width / 2),
      y: centerY - (leftCard.rect.top + leftCard.rect.height / 2),
      scale,
    },
    [rightCard.index]: {
      x: centerX + halfOffset - (rightCard.rect.left + rightCard.rect.width / 2),
      y: centerY - (rightCard.rect.top + rightCard.rect.height / 2),
      scale,
    },
  }
}

function cardFlyStyle(index: number): Record<string, string> | undefined {
  const target = flyTargets.value[index]
  if (!target) return undefined
  return {
    '--fly-x': `${target.x}px`,
    '--fly-y': `${target.y}px`,
    '--fly-scale': `${target.scale}`,
  }
}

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
@use '@/assets/styles/mixins' as *;

.flip-pairs-board {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: safe center;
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

.flip-pairs-board :deep(.entrance-card__dots) {
  margin-bottom: 12px;
}

.flip-pairs-board__grid {
  display: grid;
  grid-template-columns: repeat(var(--cols-mobile), minmax(0, 1fr));
  align-content: center;
  gap: 8px;
  width: 100%;
  margin: auto;
  padding-bottom: 4px;
  isolation: isolate;

  &:focus {
    outline: none;
  }

  @include tablet {
    grid-template-columns: repeat(var(--cols-desktop), minmax(0, 1fr));
    gap: 10px;
    // 292px — рамка карточки и одинаковые отступы сверху и снизу; ниже 300px слова на карточках не читаются
    max-width: min(100%, calc(max(300px, var(--player-slot-height, 100dvh) - 292px) * var(--cols-desktop) / var(--rows-desktop)));
  }

  // Карточек в ряду — сколько помещается, лишние ряды листаются: в высоту экрана слова не влезли бы
  @include phone-landscape {
    grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
    gap: 8px;
    max-width: 100%;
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

.flip-pairs-board__grid--layout-16,
.flip-pairs-board__grid--layout-20 {
  @include phone-landscape {
    grid-template-rows: none;

    .flip-pairs-board__card:nth-child(n) {
      grid-area: auto;
    }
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
  border-radius: var(--radius-m);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
  perspective: 900px;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.25s ease,
    opacity 0.28s ease;

  @media (hover: hover) {
    &:hover:not(:disabled, .flip-pairs-board__card--open) {
      transform: translateY(-2px);

      .flip-pairs-board__face--back {
        border-color: var(--g-accent);
        background: var(--g-surface-hover);
      }

      .flip-pairs-board__back-nat {
        transform: scale(1.06);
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

.flip-pairs-board__card--just-matched {
  z-index: var(--z-pre-footer);
  pointer-events: none;
  animation: flip-pairs-match-celebrate 2.35s cubic-bezier(0.22, 1, 0.36, 1) forwards;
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
  border-radius: var(--radius-m);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;

  @include tablet {
    padding: 12px;
  }

  @include phone-landscape {
    padding: 6px;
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

.flip-pairs-board__back-nat {
  width: 52%;
  max-width: 68px;
  height: auto;
  filter: drop-shadow(0 1px 4px rgb(var(--rgb-night) / 0.18));
  transition: transform 0.2s ease;
}

.flip-pairs-board__face--front {
  border: 1.5px solid var(--g-accent);
  background: var(--color-white);
  color: var(--color-text);
  box-shadow: 0 4px 14px rgb(var(--rgb-night) / 0.12);
  transform: rotateY(180deg);
  text-align: center;
  // Галочка стоит на краю карточки
  overflow: visible;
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
    border-color: rgb(var(--rgb-green) / 0.75);
    background:
      linear-gradient(rgb(var(--rgb-green) / 0.08), rgb(var(--rgb-green) / 0.08)),
      var(--color-white);
    box-shadow: 0 14px 32px rgb(var(--rgb-night) / 0.24);
  }
}

.flip-pairs-board__face--image-only {
  padding: 6px;

  @include tablet {
    padding: 8px;
  }

  @include phone-landscape {
    padding: 6px;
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

  @include phone-landscape {
    gap: 4px;
    padding: 6px;
  }
}

// Выступает за верхний край карточки, чтобы не закрывать буквы
.flip-pairs-board__badge {
  position: absolute;
  top: -12px;
  right: -6px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--color-green);
  color: var(--color-white);
  box-shadow: 0 2px 6px rgb(var(--rgb-green) / 0.35);

  @include tablet {
    width: 26px;
    height: 26px;
  }

  @include phone-landscape {
    width: 22px;
    height: 22px;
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
  border-radius: var(--radius-s);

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
  border-radius: var(--radius-xs);
  object-fit: contain;
}

.flip-pairs-board__image-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
}

.flip-pairs-board__text {
  display: -webkit-box;
  width: 100%;
  overflow: hidden;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.22;
  overflow-wrap: break-word;
  @include hyphenate-long-words(10, 3);
  text-wrap: balance;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;

  @include tablet {
    font-size: var(--text-l);
  }

  @include desktop {
    font-size: var(--text-xl);
  }

  @include phone-landscape {
    font-size: var(--text-s);
  }

  .flip-pairs-board__card--matched & {
    opacity: 0.8;
  }

  .flip-pairs-board__grid--cols-2 & {
    font-size: var(--text-xl);

    @include tablet {
      font-size: var(--text-3xl);
    }

    @include phone-landscape {
      font-size: var(--text-s);
    }
  }

  .flip-pairs-board__grid--cols-3 & {
    font-size: var(--text-l);

    @include tablet {
      font-size: var(--text-2xl);
    }

    @include phone-landscape {
      font-size: var(--text-s);
    }
  }

  .flip-pairs-board__face--both & {
    flex: none;
    font-size: var(--text-xs);
    -webkit-line-clamp: 2;
    line-clamp: 2;

    @include tablet {
      font-size: var(--text-m);
    }

    @include phone-landscape {
      font-size: var(--text-xs);
    }
  }
}

// Ступени для длинного текста, их выбирает useCardFit: сначала мельче шрифт, потом выше карточки, в конце — крупнее карточки
.flip-pairs-board__grid[data-fit] {
  .flip-pairs-board__text {
    display: block;
    flex: none;
    font-size: var(--text-xs);
  }
}

.flip-pairs-board__grid[data-fit='small'] {
  .flip-pairs-board__face:not(.flip-pairs-board__face--both) .flip-pairs-board__text {
    font-size: var(--text-s);
  }
}

.flip-pairs-board__grid[data-fit='smallest'] {
  .flip-pairs-board__text {
    line-height: 1.1;
  }
}

.flip-pairs-board__grid[data-fit='tall'] {
  .flip-pairs-board__card {
    aspect-ratio: 2 / 3;

    @include tablet-or-phone-landscape {
      aspect-ratio: 1;
    }
  }
}

.flip-pairs-board__grid[data-fit='large'] {
  grid-template-columns: repeat(2, minmax(0, 1fr));

  @include tablet-or-phone-landscape {
    grid-template-rows: none;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    max-width: 100%;

    .flip-pairs-board__card:nth-child(n) {
      grid-area: auto;
    }
  }

  @include desktop {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  }

  .flip-pairs-board__text {
    font-size: var(--text-s);

    @include desktop {
      font-size: var(--text-m);
    }
  }

  .flip-pairs-board__face--both .flip-pairs-board__text {
    font-size: var(--text-xs);

    @include desktop {
      font-size: var(--text-s);
    }
  }
}

@keyframes flip-pairs-match-celebrate {
  0%,
  11% {
    transform: translate(0, 0) scale(1);
    opacity: 1;
  }

  28% {
    transform: translate(var(--fly-x, 0px), var(--fly-y, 0px)) scale(var(--fly-scale, 1.3));
    opacity: 1;
  }

  85% {
    transform: translate(var(--fly-x, 0px), var(--fly-y, 0px)) scale(var(--fly-scale, 1.3));
    opacity: 1;
  }

  100% {
    transform: translate(var(--fly-x, 0px), var(--fly-y, 0px)) scale(0.2);
    opacity: 0;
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
  .flip-pairs-board__back-nat {
    transition: none;
  }

  .flip-pairs-board__card:active:not(:disabled, .flip-pairs-board__card--open) {
    transform: none;
  }

  .flip-pairs-board__card--mismatch,
  .flip-pairs-board__card--just-matched {
    animation: none;
  }
}
</style>
