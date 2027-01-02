<template>
  <section class="ws-board">
    <p class="ws-board__sr-only" aria-live="polite">{{ store.wrongCells.length > 0 ? t('play.feedbackWrong') : '' }}</p>
    <PlayTimerPortal v-if="store.timer.mode !== 'none'">
      <PlayTimer :mode="store.timer.mode" />
    </PlayTimerPortal>

    <EntranceCard
      class="ws-board__card"
      items=".ws-board__header, .ws-board__grid"
      @entering="store.holdClock()"
      @landed="onLanded"
    >
      <div class="ws-board__header" :class="{ 'ws-board__header--zoomable': canZoom }">
      <p ref="progress" class="ws-board__progress" role="status" tabindex="-1">
        {{ t('wordSearchPlay.progress', { found: store.foundCount, total: store.wordCount }) }}
      </p>
      <p class="ws-board__hint">{{ hintText }}</p>
      <button
        v-if="canZoom"
        ref="zoomButton"
        class="ws-board__zoom"
        type="button"
        data-view-control
        :aria-label="t('wordSearchPlay.zoom')"
        :aria-pressed="isZoomed"
        @click="toggleZoom"
      >
        <!-- Иконка: Lucide, лицензия ISC, https://lucide.dev -->
        <svg class="ws-board__zoom-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
          <path d="M8 11h6" />
          <path v-if="!isZoomed" d="M11 8v6" />
        </svg>
      </button>
    </div>

    <div ref="frameEl" class="ws-board__frame" :class="{ 'ws-board__frame--zoomed': isZoomed }">
    <div
      ref="gridEl"
      class="ws-board__grid"
      :class="{ 'ws-board__grid--dense': store.width >= 10, 'ws-board__grid--zoomed': isZoomed }"
      :style="{ '--ws-cols': store.width }"
      role="group"
      :aria-label="t('wordSearchPlay.gridLabel')"
      @pointerdown="onGridPointerDown"
      @pointermove="selection.onPointerMove"
      @pointerup="selection.onPointerUp"
      @pointercancel="selection.onPointerCancel"
    >
      <template v-for="(row, rowIndex) in store.grid" :key="rowIndex">
        <button
          v-for="(letter, colIndex) in row"
          :key="`${rowIndex}-${colIndex}`"
          type="button"
          class="ws-board__cell"
          :class="cellClasses(rowIndex, colIndex)"
          :tabindex="focusedCell.row === rowIndex && focusedCell.col === colIndex ? 0 : -1"
          :aria-label="cellLabel(letter, rowIndex, colIndex)"
          :aria-pressed="isCellSelected(rowIndex, colIndex)"
          @focus="focusedCell = { row: rowIndex, col: colIndex }"
          @click="onCellClick(rowIndex, colIndex)"
          @keydown="onCellKeydown(rowIndex, colIndex, $event)"
        >
          {{ letter }}
        </button>
      </template>
    </div>
    </div>
    </EntranceCard>

    <p v-if="store.timedOut" class="ws-board__time-up">{{ t('play.timer.timeUp') }}</p>
    <div v-if="store.actionError" class="ws-board__error-box" role="alert">
      <p class="ws-board__error">{{ errorText }}</p>
      <button
        v-if="store.actionError === 'conflict'"
        class="ws-board__reload"
        type="button"
        @click="store.restart()"
      >
        {{ t('play.restart') }}
      </button>
    </div>

    <div v-if="store.actionError !== 'conflict'" class="ws-board__footer" :class="{ 'ws-board__footer--waiting': !landed }">
      <button
        class="ws-board__finish"
        type="button"
        :disabled="store.isFinishing || store.isCompleting"
        @click="store.finish()"
      >
        {{ finishLabel }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { PlayWordSearchSegment } from '@nataskium/shared/schemas'
import { storeToRefs } from 'pinia'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, PlayTimer, PlayTimerPortal, usePlayerSound } from '@/features/play-session'
import { focusInPlace } from '@/shared'
import { useWordSearchPlayStore, wsCellKey } from '../store'
import { useWordSearchSelection, type GridPoint } from '../useWordSearchSelection'
import { useWordSearchZoom } from '../useWordSearchZoom'

const { t } = useI18n()
const store = useWordSearchPlayStore()
const playSound = usePlayerSound()
const gridEl = useTemplateRef<HTMLElement>('gridEl')
const frameEl = useTemplateRef<HTMLElement>('frameEl')
const zoomButton = useTemplateRef<HTMLButtonElement>('zoomButton')
const landed = ref(false)

const progress = useTemplateRef<HTMLElement>('progress')

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  focusInPlace(progress.value)
}

const { width, height, allowDiagonals } = storeToRefs(store)

const isBoardDisabled = computed(
  () => store.isChecking || store.isFinishing || store.isCompleting || store.timedOut,
)

const errorText = computed(() => {
  if (store.actionError === 'conflict') return t('play.changed')
  return store.timedOut ? t('play.failed') : t('wordSearchPlay.checkFailed')
})

const finishLabel = computed(() => {
  if (store.isFinishing) return t('wordSearchPlay.finishing')
  return store.timedOut ? t('play.retry') : t('wordSearchPlay.finish')
})

async function handleSelect(segment: PlayWordSearchSegment): Promise<void> {
  const outcome = await store.checkSelection(segment)
  if (outcome === 'correct') playSound('correct')
  else if (outcome === 'wrong') playSound('wrong')
}

const selection = useWordSearchSelection({
  gridEl,
  width,
  height,
  allowDiagonals,
  disabled: isBoardDisabled,
  onSelect: (segment) => {
    void handleSelect(segment)
  },
})

// В сетке одна остановка Tab, между клетками — стрелки: иначе до «Завершить» пришлось бы пройти все клетки
const focusedCell = ref({ row: 0, col: 0 })

const { canZoom, isZoomed, toggleZoom } = useWordSearchZoom({
  frameEl,
  gridEl,
  columns: width,
  cellToKeep: (zoomed) => selection.anchorCell.value ?? (zoomed ? visibleCenterCell() : focusedCell.value),
})

function cellButton({ row, col }: GridPoint): HTMLButtonElement | undefined {
  return gridEl.value?.querySelectorAll<HTMLButtonElement>('button')[row * store.width + col]
}

// После поворота лупа не нужна и исчезает: фокус с неё переходит на текущую клетку
watch(canZoom, async (isShown) => {
  if (isShown || !zoomButton.value || document.activeElement !== zoomButton.value) return
  await nextTick()
  focusInPlace(cellButton(selection.anchorCell.value ?? focusedCell.value))
})

const hintText = computed(() => {
  if (selection.anchorCell.value) return t('wordSearchPlay.hintAnchor')
  return isZoomed.value ? t('wordSearchPlay.hintZoomed') : t('wordSearchPlay.hint')
})

function visibleCenterCell(): GridPoint | null {
  const frame = frameEl.value?.getBoundingClientRect()
  if (!frame) return null
  const top = Math.max(frame.top, 0)
  const bottom = Math.min(frame.bottom, window.innerHeight)
  return selection.pointFromClient(frame.left + frame.width / 2, (top + bottom) / 2)
}

// В крупном виде палец листает сетку, поэтому буквы выбираются нажатием: браузер не шлёт click после прокрутки
function onGridPointerDown(event: PointerEvent): void {
  if (!isZoomed.value) selection.onPointerDown(event)
}

function onCellClick(row: number, col: number): void {
  if (isZoomed.value) selection.onCellTap({ row, col })
}

const ARROW_STEPS: Record<string, { row: number; col: number }> = {
  ArrowUp: { row: -1, col: 0 },
  ArrowDown: { row: 1, col: 0 },
  ArrowLeft: { row: 0, col: -1 },
  ArrowRight: { row: 0, col: 1 },
}

function onCellKeydown(row: number, col: number, event: KeyboardEvent): void {
  const step = ARROW_STEPS[event.key]
  if (step === undefined) {
    selection.onCellKeydown(row, col, event)
    return
  }
  event.preventDefault()
  const next = { row: row + step.row, col: col + step.col }
  if (next.row < 0 || next.row >= store.height || next.col < 0 || next.col >= store.width) return
  focusInPlace(cellButton(next))
}

function cellLabel(letter: string, row: number, col: number): string {
  const label = t('wordSearchPlay.cellLabel', { letter, row: row + 1, col: col + 1 })
  const isFound = store.foundCellColorMap[wsCellKey(row, col)] !== undefined
  return isFound ? `${label}, ${t('wordSearchPlay.foundStatus')}` : label
}

function isCellSelected(row: number, col: number): boolean {
  return selection.activeSelectionKeys.value.has(wsCellKey(row, col))
}

function cellClasses(row: number, col: number): Record<string, boolean> {
  const key = wsCellKey(row, col)
  const foundColor = store.foundCellColorMap[key]
  const isAnchor = selection.anchorCell.value?.row === row && selection.anchorCell.value?.col === col
  const classes: Record<string, boolean> = {
    'ws-board__cell--selecting': selection.activeSelectionKeys.value.has(key),
    'ws-board__cell--anchor': isAnchor,
    'ws-board__cell--wrong': store.wrongCells.includes(key),
    'ws-board__cell--just-found': store.justFoundCells.includes(key),
    'ws-board__cell--found': foundColor !== undefined,
  }
  if (foundColor !== undefined) {
    classes[`ws-board__cell--c${foundColor}`] = true
  }
  return classes
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.ws-board {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 10px 20px;

  @include tablet {
    flex: none;
    gap: 12px;
    margin-block: auto;
    padding: 12px 20px 16px;
  }

  @include desktop {
    gap: 14px;
    padding: 14px 24px 18px;
  }
}

.ws-board__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.ws-board__card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 393px;
  margin-inline: auto;

  @include tablet {
    gap: 12px;
    max-width: 574px;
  }

  @include desktop {
    gap: 14px;
    max-width: 734px;
  }

  :fullscreen & {
    @include desktop {
      max-width: 834px;
    }
  }
}

.ws-board__header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  max-width: 355px;
  margin-inline: auto;
  text-align: center;

  @include tablet {
    max-width: 520px;
  }

  @include desktop {
    max-width: 680px;
  }
}

// Три строки подсказки: при смене её текста сетка под пальцем не сдвигается
.ws-board__header--zoomable {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px;
  column-gap: 8px;

  .ws-board__hint {
    min-height: 4.05em;
  }
}

.ws-board__zoom {
  display: grid;
  grid-row: 1 / span 2;
  grid-column: 2;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 2px solid var(--g-line);
  border-radius: 50%;
  background: var(--g-surface);
  color: var(--g-text);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease;

  @media (hover: hover) {
    &:hover {
      background: var(--g-surface-hover);
    }
  }

  &:active {
    background: var(--g-surface-hover);
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }

  &[aria-pressed='true'] {
    border-color: var(--g-accent);
  }
}

.ws-board__zoom-icon {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ws-board__progress {
  margin: 0;
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 700;

  @include tablet {
    font-size: var(--text-l);
  }
}

.ws-board__hint {
  min-height: 2.7em;
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  line-height: 1.35;

  @include tablet {
    min-height: 1.4em;
    font-size: var(--text-m);
  }
}

.ws-board__frame {
  width: 100%;
  max-width: 355px;
  margin-inline: auto;

  @include tablet {
    max-width: 520px;
  }

  @include desktop {
    max-width: 680px;
  }

  :fullscreen & {
    @include desktop {
      max-width: 780px;
    }
  }

  &--zoomed {
    overflow: auto hidden;
    overscroll-behavior-x: contain;
    border-radius: var(--radius-m);
  }
}

.ws-board__grid {
  display: grid;
  grid-template-columns: repeat(var(--ws-cols), minmax(0, 1fr));
  gap: 4px;
  width: 100%;
  padding: 8px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  touch-action: none;
  user-select: none;

  &--dense {
    gap: 2px;
    padding: 6px;
  }

  @include tablet {
    gap: 6px;
    padding: 12px;

    &--dense {
      gap: 4px;
      padding: 8px;
    }
  }

  @include desktop {
    gap: 7px;
    padding: 14px;

    &--dense {
      gap: 5px;
      padding: 10px;
    }
  }

  &--zoomed {
    grid-template-columns: repeat(var(--ws-cols), 38px);
    width: max-content;
    touch-action: pan-x pan-y;
  }
}

.ws-board__cell {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  padding: 0;
  border: 1.5px solid rgb(var(--rgb-night) / 0.12);
  border-radius: 7px;
  background: var(--color-white);
  color: var(--color-night);
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.15s ease, border-color 0.15s ease;

  .ws-board__grid--dense & {
    border-radius: 5px;
    font-size: var(--text-xs);
  }

  .ws-board__grid--zoomed & {
    font-size: var(--text-l);
  }

  @include tablet {
    border-radius: var(--radius-xs);
    font-size: var(--text-xl);

    .ws-board__grid--dense & {
      border-radius: 7px;
      font-size: var(--text-l);
    }
  }

  @include desktop {
    font-size: var(--text-2xl);

    .ws-board__grid--dense & {
      font-size: var(--text-xl);
    }
  }

  &:focus-visible {
    outline: 2px solid var(--g-accent);
    outline-offset: 1px;
  }
}

.ws-board__cell--found {
  border-color: transparent;
  color: var(--color-night);
}

.ws-board__cell--c0 {
  background: color-mix(in srgb, var(--color-blue) 28%, var(--color-white));
}

.ws-board__cell--c1 {
  background: color-mix(in srgb, var(--color-green) 30%, var(--color-white));
}

.ws-board__cell--c2 {
  background: color-mix(in srgb, var(--color-orange) 32%, var(--color-white));
}

.ws-board__cell--c3 {
  background: #e9d5ff;
}

.ws-board__cell--c4 {
  background: #99f6e4;
}

.ws-board__cell--c5 {
  background: #fbcfe8;
}

.ws-board__cell--selecting {
  border-color: var(--color-blue);
  background: var(--color-blue);
  color: var(--color-white);
  transform: scale(1.06);
}

.ws-board__cell--anchor {
  box-shadow: 0 0 0 2px var(--color-orange);
}

.ws-board__cell--just-found {
  animation: ws-pop 0.3s ease;
}

.ws-board__cell--wrong {
  border-color: var(--g-bad);
  background: var(--g-bad-soft);
  color: var(--g-text);
  animation: ws-shake 0.36s ease;
}

.ws-board__time-up {
  margin: 0;
  text-align: center;
}

.ws-board__error-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.ws-board__error {
  margin: 0;
  color: var(--g-bad);
  font-size: var(--text-s);
  font-weight: 600;
  text-align: center;
}

.ws-board__reload {
  @include play-secondary;
}

.ws-board__footer {
  display: flex;
  justify-content: center;
  width: 100%;
  margin-top: 4px;
  transition: opacity 0.3s ease;

  &--waiting {
    visibility: hidden;
    opacity: 0;
  }
}

.ws-board__finish {
  @include play-secondary;
  min-width: 160px;
}

@keyframes ws-pop {
  0% {
    transform: scale(0.92);
  }

  50% {
    transform: scale(1.1);
  }

  100% {
    transform: scale(1);
  }
}

@keyframes ws-shake {
  0%,
  100% {
    transform: translateX(0);
  }

  25% {
    transform: translateX(-3px);
  }

  75% {
    transform: translateX(3px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ws-board__zoom,
  .ws-board__cell,
  .ws-board__cell--just-found,
  .ws-board__cell--wrong {
    animation: none;
    transition: none;
  }
}
</style>
