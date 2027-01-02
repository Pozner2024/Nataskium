<template>
  <div class="crossword-board">
    <PlayTimerPortal v-if="store.timer.mode !== 'none'">
      <PlayTimer :mode="store.timer.mode" />
    </PlayTimerPortal>

    <!-- Единый скрытый input (16px) вне скролла сетки для стабильной работы клавиатуры и IME на iOS/Android -->
    <input
      ref="hiddenInput"
      class="crossword-board__hidden-input"
      type="text"
      inputmode="text"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="characters"
      spellcheck="false"
      enterkeyhint="done"
      :disabled="store.timedOut"
      :aria-label="t('crosswordPlay.inputLabel')"
      :aria-describedby="store.activeWord ? clueId : undefined"
      @beforeinput="onHiddenBeforeInput"
      @input="onHiddenInput"
      @compositionend="onHiddenCompositionEnd"
      @keydown="onHiddenKeydown"
    >

    <p class="crossword-board__sr-only" aria-live="polite">{{ verdictText }}</p>

    <div class="crossword-board__meta">
      <p ref="progress" class="crossword-board__progress" tabindex="-1">
        {{ t('crosswordPlay.progress', { solved: store.solvedCount, total: store.totalWords }) }}
      </p>
    </div>

    <EntranceCard
      items=".crossword-board__clue-slot, .crossword-board__grid-wrap"
      @entering="store.holdClock()"
      @landed="onLanded"
    >
      <div class="crossword-board__clue-slot">
      <div v-if="store.activeWord" :id="clueId" class="crossword-board__clue-bar">
        <div class="crossword-board__clue-body">
          <span class="crossword-board__clue-tag">
            {{ store.activeWord.number }} ·
            {{ store.activeWord.direction === 'across' ? t('crosswordPlay.acrossShort') : t('crosswordPlay.downShort') }}
          </span>
          <p class="crossword-board__clue-text">{{ store.activeWord.clue }}</p>
        </div>
      </div>
      <p v-else class="crossword-board__pick-hint">
        {{ t('crosswordPlay.pickWordHint') }}
      </p>
    </div>

    <div class="crossword-board__grid-wrap">
      <div
        class="crossword-board__grid"
        :style="{ '--cw-cols': store.width, '--cw-rows': store.height }"
        role="group"
        :aria-label="t('crosswordPlay.gridLabel')"
      >
        <template v-for="(cell, idx) in gridCells" :key="idx">
          <div v-if="cell === null" class="crossword-board__void" aria-hidden="true" />
          <button
            v-else
            class="crossword-board__cell"
            :class="{
              'crossword-board__cell--in-word': activeWordKeys.has(cell.key),
              'crossword-board__cell--cursor': cursorKey === cell.key,
              'crossword-board__cell--locked': Boolean(store.lockedCells[cell.key]),
              'crossword-board__cell--just-solved': justSolvedKeys.has(cell.key),
              'crossword-board__cell--wrong': wrongWordKeys.has(cell.key) && !store.lockedCells[cell.key],
            }"
            type="button"
            :disabled="store.timedOut"
            :aria-label="cellAriaLabel(cell)"
            @click="onCellClick(cell.row, cell.col)"
          >
            <span v-if="cell.number" class="crossword-board__num" aria-hidden="true">{{ cell.number }}</span>
            <span class="crossword-board__letter">{{ store.cells[cell.key] ?? '' }}</span>
          </button>
        </template>
      </div>
    </div>
    </EntranceCard>

    <p v-if="store.timedOut">{{ t('play.timer.timeUp') }}</p>
    <p v-if="store.actionError === 'conflict'" class="crossword-board__error" role="alert">
      {{ t('play.changed') }}
    </p>
    <p v-else-if="store.actionError === 'failed'" class="crossword-board__error" role="alert">
      {{ store.timedOut ? t('play.failed') : t('crosswordPlay.checkFailed') }}
    </p>

    <div class="crossword-board__footer" :class="{ 'crossword-board__footer--waiting': !landed }">
      <button v-if="store.actionError === 'conflict'" class="crossword-board__finish" type="button" @click="store.load()">
        {{ t('play.restart') }}
      </button>
      <button
        v-else
        class="crossword-board__finish"
        type="button"
        :disabled="store.isFinishing || store.isChecking || store.isCompleting"
        @click="store.finish()"
      >
        {{ finishLabel }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, PlayTimer, PlayTimerPortal, usePlayerSound } from '@/features/play-session'
import { focusInPlace } from '@/shared'
import { useCrosswordPlayStore, wordCellsOf } from '../store'

type GridCell = { row: number; col: number; key: string; number?: number }

const { t } = useI18n()
const store = useCrosswordPlayStore()
const playSound = usePlayerSound()
const hiddenInput = useTemplateRef<HTMLInputElement>('hiddenInput')
const progress = useTemplateRef<HTMLElement>('progress')
const landed = ref(false)
const clueId = useId()

const verdictText = computed(() => {
  if (store.wrongWordIndex !== null) return t('play.feedbackWrong')
  if (store.justSolvedWordIndex === null) return ''
  return `${t('play.feedbackCorrect')}. ${t('crosswordPlay.progress', { solved: store.solvedCount, total: store.totalWords })}`
})

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  // Не на скрытое поле ввода: на телефоне оно сразу открыло бы клавиатуру
  focusInPlace(progress.value)
}

const finishLabel = computed(() => {
  if (store.isFinishing) return t('crosswordPlay.finishing')
  return store.timedOut ? t('play.retry') : t('crosswordPlay.finish')
})

const gridCells = computed<Array<GridCell | null>>(() => {
  const w = store.width
  const h = store.height
  if (w === 0 || h === 0) return []
  const flat: Array<GridCell | null> = Array.from({ length: w * h }, () => null)

  for (const word of store.words) {
    const list = wordCellsOf(word)
    list.forEach((pos, idx) => {
      const flatIdx = pos.row * w + pos.col
      const existing = flat[flatIdx]
      flat[flatIdx] = {
        row: pos.row,
        col: pos.col,
        key: pos.key,
        number: idx === 0 ? word.number : existing?.number,
      }
    })
  }
  return flat
})

const activeWordKeys = computed(() => {
  const word = store.activeWord
  if (!word) return new Set<string>()
  return new Set(wordCellsOf(word).map((c) => c.key))
})

const cursorKey = computed(() => {
  const word = store.activeWord
  if (!word) return null
  const list = wordCellsOf(word)
  return list[store.cursorOffset]?.key ?? null
})

const justSolvedKeys = computed(() => {
  if (store.justSolvedWordIndex === null) return new Set<string>()
  const word = store.words[store.justSolvedWordIndex]
  if (!word) return new Set<string>()
  return new Set(wordCellsOf(word).map((c) => c.key))
})

const wrongWordKeys = computed(() => {
  if (store.wrongWordIndex === null) return new Set<string>()
  const word = store.words[store.wrongWordIndex]
  if (!word) return new Set<string>()
  return new Set(wordCellsOf(word).map((c) => c.key))
})

const INPUT_SENTINEL = ' '
let handledBackspaceInBeforeInput = false

function resetInputSentinel(el: HTMLInputElement | null): void {
  if (!el) return
  el.value = INPUT_SENTINEL
  try {
    el.setSelectionRange(INPUT_SENTINEL.length, INPUT_SENTINEL.length)
  } catch {
    // Некоторые мобильные браузеры не поддерживают setSelectionRange в фоне
  }
}

function focusInput(): void {
  const el = hiddenInput.value
  if (!el) return
  resetInputSentinel(el)
  el.focus({ preventScroll: true })
}

function onCellClick(row: number, col: number): void {
  store.selectCell(row, col)
  focusInput()
}

async function processTypedValue(raw: string): Promise<void> {
  const cleaned = raw.replace(/\s+/g, '')
  if (!cleaned) return
  const outcome = await store.typeText(cleaned)
  if (outcome === 'correct') playSound('correct')
  else if (outcome === 'wrong') playSound('wrong')
}

function onHiddenBeforeInput(event: Event): void {
  const inputEvent = event as InputEvent
  if (inputEvent.inputType === 'deleteContentBackward') {
    handledBackspaceInBeforeInput = true
    event.preventDefault()
    store.backspace()
    resetInputSentinel(hiddenInput.value)
  }
}

async function onHiddenInput(event: Event): Promise<void> {
  const inputEvent = event as InputEvent
  if (inputEvent.isComposing) return
  const target = event.target as HTMLInputElement
  const value = target.value
  if (value === '') {
    if (!handledBackspaceInBeforeInput) store.backspace()
    handledBackspaceInBeforeInput = false
    resetInputSentinel(target)
    return
  }
  handledBackspaceInBeforeInput = false
  resetInputSentinel(target)
  await processTypedValue(value)
}

async function onHiddenCompositionEnd(event: CompositionEvent): Promise<void> {
  const target = event.target as HTMLInputElement
  const value = target.value
  resetInputSentinel(target)
  await processTypedValue(value)
}

async function onHiddenKeydown(event: KeyboardEvent): Promise<void> {
  if (event.key === 'Backspace') {
    event.preventDefault()
    handledBackspaceInBeforeInput = true
    store.backspace()
    resetInputSentinel(hiddenInput.value)
    return
  }
  if (event.key === 'Enter' && store.activeWordIndex !== null) {
    event.preventDefault()
    const outcome = await store.checkWord(store.activeWordIndex)
    if (outcome === 'correct') playSound('correct')
    else if (outcome === 'wrong') playSound('wrong')
  }
}

function cellAriaLabel(cell: GridCell): string {
  const letter = store.cells[cell.key]
  const place = t('crosswordPlay.cellLabel', { row: cell.row + 1, col: cell.col + 1 })
  const base = cell.number ? `${cell.number}, ${place}` : place
  return letter ? `${base}: ${letter}` : base
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.crossword-board {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-height: 0;

  @include tablet {
    gap: 14px;
    padding: 4px 12px 8px;
  }

  @include desktop {
    gap: 16px;
    padding: 6px 20px 12px;
  }
}

.crossword-board__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.crossword-board__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;

  // На телефоне сетка остаётся сверху: снизу её закрыла бы клавиатура
  @include tablet {
    margin-top: auto;
  }
}

.crossword-board__progress {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 700;
}

.crossword-board__clue-slot {
  width: 100%;
  min-height: 58px;
  margin: 0 auto;

  @include tablet {
    max-width: 640px;
    min-height: 66px;
  }

  @include desktop {
    max-width: 720px;
  }
}

.crossword-board__clue-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1.5px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);

  @include tablet {
    padding: 12px 18px;
  }
}

.crossword-board__clue-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.crossword-board__clue-tag {
  color: var(--g-accent);
  font-size: var(--text-xs);
  font-weight: 700;

  @include tablet {
    font-size: var(--text-s);
  }
}

.crossword-board__clue-text {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: break-word;
  @include hyphenate-long-words;

  @include tablet {
    font-size: var(--text-m);
  }

  @include desktop {
    font-size: var(--text-l);
  }
}

.crossword-board__pick-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 58px;
  margin: 0;
  padding: 10px 14px;
  border: 1.5px dashed var(--g-line);
  border-radius: var(--radius-m);
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 600;
  text-align: center;

  @include tablet {
    min-height: 66px;
    font-size: var(--text-m);
  }
}

.crossword-board__grid-wrap {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: safe center;
  width: 100%;
  overflow-x: auto;
  padding: 4px 2px;
}

.crossword-board__hidden-input {
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  padding: 0;
  border: 0;
  opacity: 0;
  font-size: var(--text-m);
  pointer-events: none;
}

.crossword-board__grid {
  --cw-cell: 36px;

  display: grid;
  grid-template-columns: repeat(var(--cw-cols), var(--cw-cell));
  gap: 3px;
  width: fit-content;
  margin-block: auto;

  @include tablet {
    --cw-cell: clamp(38px, min(calc(64vw / var(--cw-cols)), calc((100dvh - var(--header-height) - 300px) / var(--cw-rows))), 60px);

    gap: 5px;
  }

  @include desktop {
    --cw-cell: clamp(44px, min(calc(68vw / var(--cw-cols)), calc((100dvh - var(--header-height) - 300px) / var(--cw-rows))), 74px);

    gap: 6px;
  }
}

.crossword-board__void {
  width: 100%;
  aspect-ratio: 1 / 1;
}

.crossword-board__cell {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1 / 1;
  padding: 0;
  border: 1.5px solid var(--g-line);
  border-radius: var(--radius-xs);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    background-color 0.18s ease,
    transform 0.18s ease;

  @include tablet {
    border-radius: var(--radius-s);
  }

  @media (hover: hover) {
    &:hover {
      border-color: var(--g-accent);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--g-focus);
    outline-offset: 2px;
  }
}

.crossword-board__cell--in-word {
  border-color: var(--g-accent);
  background:
    linear-gradient(rgb(var(--rgb-blue) / 0.14), rgb(var(--rgb-blue) / 0.14)),
    var(--color-white);
}

.crossword-board__cell--locked {
  border-color: rgb(var(--rgb-green) / 0.75);
  background:
    linear-gradient(rgb(var(--rgb-green) / 0.2), rgb(var(--rgb-green) / 0.2)),
    var(--color-white);
  color: var(--color-text);
}

.crossword-board__cell--cursor {
  border-width: 2px;
  border-color: var(--color-orange);
  background:
    linear-gradient(rgb(var(--rgb-orange) / 0.2), rgb(var(--rgb-orange) / 0.2)),
    var(--color-white);
}

.crossword-board__cell--just-solved {
  border-color: var(--color-green);
  background:
    linear-gradient(rgb(var(--rgb-green) / 0.34), rgb(var(--rgb-green) / 0.34)),
    var(--color-white);
  animation: crossword-correct-pop 0.45s ease;
}

.crossword-board__cell--wrong {
  border-color: var(--color-red);
  background:
    linear-gradient(rgb(var(--rgb-red) / 0.24), rgb(var(--rgb-red) / 0.24)),
    var(--color-white);
  animation: crossword-wrong-shake 0.36s ease;
}

.crossword-board__num {
  position: absolute;
  top: 1px;
  left: 2px;
  color: var(--color-blue-dark);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;

  @include tablet {
    top: 3px;
    left: 4px;
    font-size: max(10px, calc(var(--cw-cell) * 0.21));
  }
}

// На телефоне буква ниже середины: двузначный номер не задевает Ё, Й, Ä
.crossword-board__letter {
  position: relative;
  top: 4px;
  font-size: var(--text-m);
  font-weight: 800;
  line-height: 1;

  @include tablet {
    top: 0;
    font-size: max(18px, calc(var(--cw-cell) * 0.44));
  }
}

.crossword-board__error {
  margin: 0 auto;
  padding: 8px 12px;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-orange) / 0.16);
  color: var(--g-text);
  font-size: var(--text-s);
  font-weight: 600;
}

.crossword-board__footer {
  display: flex;
  justify-content: center;

  @include tablet {
    margin-bottom: auto;
  }

  padding-top: 4px;
  transition: opacity 0.3s ease;

  &--waiting {
    visibility: hidden;
    opacity: 0;
  }
}

.crossword-board__finish {
  @include play-secondary;
  width: 100%;

  @include tablet {
    width: auto;
    min-width: 220px;
  }
}

@keyframes crossword-correct-pop {
  0% {
    transform: scale(1);
  }

  45% {
    transform: scale(1.1);
  }

  100% {
    transform: scale(1);
  }
}

@keyframes crossword-wrong-shake {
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
  .crossword-board__cell {
    transition: none;
  }

  .crossword-board__cell--just-solved,
  .crossword-board__cell--wrong {
    animation: none;
  }
}
</style>
