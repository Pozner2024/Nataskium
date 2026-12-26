<template>
  <div
    class="puzzle-board"
    :class="{ 'puzzle-board--small': size === 2 }"
    :style="{ '--columns': size === 2 ? total : size }"
    @keydown.esc="clearSelection(true)"
  >
    <div ref="progress" class="puzzle-board__progress" role="status" aria-atomic="true" tabindex="-1">
      <span :key="wrong !== null ? `wrong-${wrongCount}` : hint" :class="{ 'puzzle-board__error': wrong !== null }">{{ hint }}</span>
      <span class="puzzle-board__count">{{ placed.size }} / {{ total }}</span>
    </div>

    <svg
      ref="board"
      class="puzzle-board__board"
      :viewBox="`0 0 ${side} ${side}`"
      :aria-label="t('puzzlePlay.board')"
      role="group"
    >
      <defs>
        <pattern :id="pictureId" patternUnits="userSpaceOnUse" :width="side" :height="side">
          <image :href="initial.imageUrl" :width="side" :height="side" preserveAspectRatio="xMidYMid slice" />
        </pattern>
      </defs>
      <path
        v-for="(path, index) in paths"
        :key="index"
        class="puzzle-board__slot"
        :class="{
          'puzzle-board__slot--placed': placed.has(index),
          'puzzle-board__slot--over': over === index,
          'puzzle-board__slot--wrong': wrong === index,
        }"
        :d="path"
        :data-index="index"
        :fill="placed.has(index) ? picture : undefined"
        :role="placed.has(index) ? undefined : 'button'"
        :aria-hidden="placed.has(index) ? 'true' : undefined"
        :aria-label="placed.has(index) ? undefined : t('puzzlePlay.slot', { row: Math.floor(index / size) + 1, col: index % size + 1 })"
        :tabindex="canPlace(index) ? 0 : undefined"
        :aria-disabled="placed.has(index) ? undefined : !canPlace(index)"
        @click="place(index)"
        @keydown.enter.prevent="place(index, true)"
        @keydown.space.prevent="place(index, true)"
      />
    </svg>

    <div ref="tray" class="puzzle-board__tray">
      <button
        v-for="(index, position) in order"
        :key="index"
        type="button"
        class="puzzle-board__piece"
        :class="{ 'puzzle-board__piece--lifted': ghost?.index === index, 'puzzle-board__piece--placed': placed.has(index) }"
        :disabled="!active || placed.has(index)"
        :data-index="index"
        :aria-pressed="selected === index"
        :aria-label="t('puzzlePlay.piece', { n: position + 1 })"
        @click="choose(index, $event)"
        @pointerdown="start($event, index)"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="cancel"
        @lostpointercapture="cancel"
      >
        <svg class="puzzle-board__cutout" :viewBox="pieceViewBox(index)" aria-hidden="true">
          <path :d="paths[index]" :fill="picture" />
        </svg>
      </button>
    </div>

    <svg
      v-if="ghost"
      class="puzzle-board__cutout puzzle-board__cutout--dragged"
      :style="{ left: `${ghost.x}px`, top: `${ghost.y}px`, width: `${ghost.width}px` }"
      :viewBox="pieceViewBox(ghost.index)"
      aria-hidden="true"
    >
      <path :d="paths[ghost.index]" :fill="picture" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import type { PlayPuzzleResponse } from '@nataskium/shared/schemas'
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from '#imports'
import { buildQuestionOrder, usePlayerSound } from '@/features/play-session'
import { PUZZLE_CELL, focusInPlace, puzzlePiecePath } from '@/shared'
import { usePuzzleDrag } from './usePuzzleDrag'

const TAB_SPACE = 24
const CUTOUT_SIZE = PUZZLE_CELL + TAB_SPACE * 2
const props = defineProps<{ initial: PlayPuzzleResponse; active: boolean }>()
const emit = defineEmits<{ complete: [] }>()
const { t } = useI18n()
const playSound = usePlayerSound()
const board = useTemplateRef('board')
const tray = useTemplateRef('tray')
const progress = useTemplateRef('progress')
defineExpose({ focus: () => focusInPlace(progress.value) })
const pictureId = useId()
const picture = `url(#${pictureId})`
const size = props.initial.size
const side = size * PUZZLE_CELL
const total = size * size
const paths = Array.from({ length: total }, (_, index) => puzzlePiecePath(index, size))
const order = buildQuestionOrder(total, true)
const placed = ref(new Set<number>())
const selected = ref<number | null>(null)
const wrong = ref<number | null>(null)
const wrongCount = ref(0)
const { ghost, over, start, move, end, cancel, isDragClick } = usePuzzleDrag(board, select, place)

const hint = computed(() => {
  if (wrong.value !== null) return t('puzzlePlay.wrong')
  if (selected.value !== null) return t('puzzlePlay.place')
  return placed.value.size > 0 ? t('puzzlePlay.correct') : t('puzzlePlay.choose')
})

function pieceViewBox(index: number) {
  const x = index % size * PUZZLE_CELL - TAB_SPACE
  const y = Math.floor(index / size) * PUZZLE_CELL - TAB_SPACE
  return `${x} ${y} ${CUTOUT_SIZE} ${CUTOUT_SIZE}`
}

function clearSelection(restoreFocus = false) {
  const previous = selected.value
  cancel()
  selected.value = null
  wrong.value = null
  if (!restoreFocus || previous === null) return
  focusInPlace(tray.value?.querySelector<HTMLButtonElement>(`button[data-index="${previous}"]:not([disabled])`))
}

function select(index: number) {
  selected.value = index
  wrong.value = null
  playSound('select')
}

async function choose(index: number, event: MouseEvent) {
  if (!props.active || isDragClick(event)) return
  if (selected.value === index) return clearSelection()
  select(index)
  if (event.detail !== 0) return
  await nextTick()
  board.value?.querySelector<SVGPathElement>('[tabindex="0"]')?.focus()
}

function canPlace(index: number) {
  return props.active && selected.value !== null && !placed.value.has(index)
}

async function place(index: number, keyboard = false) {
  if (!canPlace(index)) return
  if (selected.value !== index) {
    wrong.value = index
    wrongCount.value += 1
    playSound('wrong')
    return
  }
  placed.value.add(index)
  clearSelection()
  playSound('correct')
  if (placed.value.size === total) return emit('complete')
  if (!keyboard) return
  await nextTick()
  focusInPlace(tray.value?.querySelector<HTMLButtonElement>('button:enabled'))
}

watch(() => props.active, (active) => {
  if (!active) cancel()
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.puzzle-board {
  --side: clamp(248px, (var(--player-slot-height, 100dvh) - 144px) / 2, 440px);
  --tray-columns: var(--columns);

  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 8px;
  color: var(--g-text);
  user-select: none;

  &--small {
    --side: clamp(248px, (var(--player-slot-height, 100dvh) - 144px) / 1.25, 480px);
  }
}

.puzzle-board__progress {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: min(100%, max(292px, var(--side)));
  min-height: 36px;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.2;
  text-align: start;
}

.puzzle-board__count {
  padding: 6px 10px;
  border-radius: var(--radius-l);
  background: var(--g-chip);
  font-family: var(--font-display);
  font-size: var(--text-s);
  white-space: nowrap;
}

.puzzle-board__error {
  color: var(--g-bad);
}

.puzzle-board__board,
.puzzle-board__tray {
  width: min(100%, var(--side));
}

.puzzle-board__board {
  display: block;
  overflow: visible;
  border-radius: 4px;
  box-shadow: 0 0 0 4px var(--g-divider);
}

.puzzle-board__slot {
  stroke: var(--g-line);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  -webkit-tap-highlight-color: transparent;

  &:not(&--placed) {
    fill: var(--g-surface);
  }

  &[aria-disabled='false'] {
    cursor: pointer;

    &:hover,
    &:active,
    &:focus-visible,
    &.puzzle-board__slot--over {
      fill: var(--g-accent-soft);
      stroke: var(--g-focus);
      stroke-width: 4;
    }

    &.puzzle-board__slot--wrong {
      fill: var(--g-bad-soft);
      stroke: var(--g-bad);
      stroke-width: 4;
    }
  }

  &--placed {
    stroke: var(--g-divider);
    stroke-width: 1;
  }
}

.puzzle-board__tray {
  display: grid;
  grid-template-columns: repeat(var(--tray-columns), minmax(0, 1fr));
  gap: 6px;
}

// На широком поле лоток справа: увеличиваем детали, не пряча их под пазлом.
@container puzzle-play (min-width: 640px) {
  .puzzle-board {
    --side: clamp(375px, var(--player-slot-height, 100dvh) - 96px, 680px);
    --wide-gap: 12px;
    --cutout-scale: 1.15;

    grid-template-columns: minmax(0, 13fr) minmax(0, 10fr);
    gap: 10px var(--wide-gap);
    align-items: start;
    max-width: calc(var(--side) * 23 / 13 + var(--wide-gap));
    margin-inline: auto;

    @include desktop {
      @media (hover: hover) and (pointer: fine) {
        --cutout-scale: 1.2;

        grid-template-columns: minmax(0, min(var(--side), 55%)) minmax(0, 1fr);
        max-width: calc(var(--side) * 2 + var(--wide-gap));
      }
    }

    &--small {
      --tray-columns: 2;
    }
  }

  .puzzle-board__progress {
    grid-column: 1 / -1;
    width: 100%;
  }

  .puzzle-board__piece > .puzzle-board__cutout {
    // Часть старого пустого поля в SVG отдаём самой детали.
    overflow: visible;
    transform: scale(var(--cutout-scale));
  }
}

.puzzle-board__piece {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  aspect-ratio: 1;
  padding: 0;
  touch-action: none;
  border: none;
  border-radius: var(--radius-s);
  background: var(--g-surface);
  cursor: grab;
  -webkit-tap-highlight-color: transparent;

  &:hover,
  &:active {
    background: var(--g-surface-hover);
  }

  &[aria-pressed='true'] {
    background: var(--g-accent-soft);
    box-shadow: inset 0 0 0 3px var(--g-accent);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 1px;
  }

  &--placed {
    visibility: hidden;
  }

  &--lifted {
    opacity: 0.4;
  }
}

.puzzle-board__cutout {
  display: block;
  width: 100%;
  pointer-events: none;
  stroke: var(--g-line);
  stroke-width: 1.5;
  filter: drop-shadow(0 2px 2px rgb(var(--rgb-night) / 0.23));

  &--dragged {
    position: fixed;
    z-index: var(--z-drag-chip);
    transform: translate(-50%, -50%) scale(1.42);
    opacity: 0.86;
  }
}
</style>
