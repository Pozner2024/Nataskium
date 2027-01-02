<template>
  <div class="anagram-board">
    <div class="anagram-board__top">
      <p ref="progress" class="anagram-board__progress" tabindex="-1">
        {{ t('anagramPlay.wordProgress', { current: store.currentIndex + 1, total: store.totalCount }) }}
      </p>
      <PlayTimerPortal>
        <PlayTimer :mode="store.timer.mode" />
      </PlayTimerPortal>
    </div>

    <div class="anagram-board__center">
      <EntranceCard
        :swap-key="store.currentIndex"
        items=".anagram-board__hint, .anagram-board__slot, .anagram-board__bank, .anagram-board__tile"
        @entering="store.holdClock()"
        @landed="onLanded"
      >
        <div class="anagram-board__stage">
      <p v-if="store.currentItem?.hint" class="anagram-board__hint">
        {{ store.currentItem.hint }}
      </p>

      <div class="anagram-board__slots" role="group" :aria-label="t('anagramPlay.slotsLabel')">
        <button
          v-for="(letterIndex, slotIndex) in store.slots"
          :key="slotIndex"
          :ref="(el) => setSlotEl(slotIndex, el)"
          class="anagram-board__slot"
          :class="{
            'anagram-board__slot--filled': letterIndex !== null,
            'anagram-board__slot--over': isOverSlot(slotIndex),
            'anagram-board__slot--ghost': drag.dragged.value?.fromSlot === slotIndex,
            'anagram-board__slot--in-place': !store.isStepChecked && isSlotInPlace(slotIndex, letterIndex),
            'anagram-board__slot--ok': store.feedback?.correct === true,
            'anagram-board__slot--wrong': store.feedback?.correct === false,
          }"
          type="button"
          :aria-label="slotLabel(slotIndex, letterIndex)"
          :disabled="store.isBoardLocked || letterIndex === null"
          @pointerdown="onSlotPointerDown($event, letterIndex, slotIndex)"
          @click="tapSlot(slotIndex)"
        >
          {{ letterIndex === null ? '' : store.currentLetters[letterIndex] }}
        </button>
      </div>

      <div
        v-if="store.feedback"
        class="anagram-board__feedback"
        :class="store.feedback.correct ? 'anagram-board__feedback--ok' : 'anagram-board__feedback--wrong'"
        role="status"
      >
        <span class="anagram-board__feedback-mark" aria-hidden="true">{{ store.feedback.correct ? '✓' : '✗' }}</span>
        <span>
          {{
            store.feedback.correct
              ? t('anagramPlay.correct')
              : t('anagramPlay.wrong', { word: store.feedback.rightWord })
          }}
        </span>
      </div>

      <div
        v-else
        ref="bank"
        class="anagram-board__bank"
        :class="{ 'anagram-board__bank--over': drag.over.value?.kind === 'bank' && drag.dragged.value?.fromSlot !== null }"
      >
        <ul v-if="store.pool.length > 0" class="anagram-board__letters" :aria-label="t('anagramPlay.bankLabel')">
          <li v-for="letterIndex in store.pool" :key="letterIndex" class="anagram-board__letter-item">
            <button
              class="anagram-board__tile"
              :class="{ 'anagram-board__tile--ghost': drag.dragged.value?.letterIndex === letterIndex }"
              type="button"
              :disabled="store.isBoardLocked"
              @pointerdown="drag.startPress($event, { letterIndex, fromSlot: null })"
              @click="tapBankLetter(letterIndex)"
            >
              {{ store.currentLetters[letterIndex] }}
            </button>
          </li>
        </ul>

        <button
          v-if="hasPlacedLetters"
          class="anagram-board__clear"
          type="button"
          :disabled="store.isBoardLocked"
          @click="store.clearWord()"
        >
          {{ t('anagramPlay.clear') }}
        </button>
      </div>
      </div>
      </EntranceCard>
    </div>

    <div ref="footer" class="anagram-board__footer" :class="{ 'anagram-board__footer--waiting': !landed }">
      <button
        v-if="store.isStepChecked"
        class="anagram-board__action"
        type="button"
        :disabled="store.isLocked"
        @click="store.advance()"
      >
        {{ store.isLastWord ? t('anagramPlay.showResult') : t('anagramPlay.nextWord') }}
      </button>
      <button
        v-else
        class="anagram-board__action"
        type="button"
        :disabled="!store.canSubmitStep"
        @click="submit"
      >
        {{
          store.busy
            ? t('anagramPlay.checking')
            : store.showAnswers
              ? t('anagramPlay.check')
              : store.isLastWord
                ? t('anagramPlay.finish')
                : t('anagramPlay.nextWord')
        }}
      </button>
    </div>

    <div
      v-if="drag.dragged.value"
      class="anagram-board__lifted"
      :style="liftedStyle"
      aria-hidden="true"
    >
      {{ store.currentLetters[drag.dragged.value.letterIndex] }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, PlayTimer, PlayTimerPortal, usePlayerSound } from '@/features/play-session'
import { focusInPlace, isDialogOpen } from '@/shared'
import { useAnagramPlayStore } from '../store'
import { useAnagramDrag, type LetterDragSource, type LetterDropTarget } from '../useAnagramDrag'

const { t } = useI18n()
const store = useAnagramPlayStore()
const playSound = usePlayerSound()
const bank = useTemplateRef<HTMLElement>('bank')
const footer = useTemplateRef<HTMLElement>('footer')
const slotEls = ref<(HTMLElement | null)[]>([])
const landed = ref(false)

const hasPlacedLetters = computed(() => store.slots.some((idx) => idx !== null))

const progress = useTemplateRef<HTMLElement>('progress')

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  focusInPlace(progress.value)
}

const drag = useAnagramDrag({
  bank,
  slots: () => store.slots.map((_, index) => slotEls.value[index] ?? null),
  isLocked: computed(() => store.isBoardLocked),
  onDrop: dropLetter,
})

const liftedStyle = computed(() => {
  const tile = drag.dragged.value
  if (!tile) return {}
  return {
    transform: `translate3d(${drag.pointer.value.x - tile.offset.x}px, ${drag.pointer.value.y - tile.offset.y}px, 0)`,
    width: tile.width > 0 ? `${tile.width}px` : undefined,
  }
})

function setSlotEl(index: number, el: Element | ComponentPublicInstance | null): void {
  slotEls.value[index] = el instanceof HTMLElement ? el : null
}

function isOverSlot(index: number): boolean {
  return drag.over.value?.kind === 'slot' && drag.over.value.index === index
}

function isSlotInPlace(slotIndex: number, letterIndex: number | null): boolean {
  if (letterIndex === null) return false
  const target = store.currentItem?.targetLetters?.[slotIndex]
  if (target === undefined) return false
  return store.currentLetters[letterIndex] === target
}

function onSlotPointerDown(event: PointerEvent, letterIndex: number | null, slotIndex: number): void {
  if (letterIndex === null) return
  drag.startPress(event, { letterIndex, fromSlot: slotIndex })
}

function slotLabel(slotIndex: number, letterIndex: number | null): string {
  const letter = letterIndex === null ? t('anagramPlay.slotEmpty') : (store.currentLetters[letterIndex] ?? '')
  return t('anagramPlay.slotLabel', { n: slotIndex + 1, letter })
}

// Нажатая буква исчезает из набора вместе с фокусом: он переходит на следующую букву, после последней — на «Проверить»
async function focusNextLetter(): Promise<void> {
  await nextTick()
  const next = bank.value?.querySelector<HTMLButtonElement>('li button') ?? footer.value?.querySelector('button')
  focusInPlace(next)
}

function tapBankLetter(letterIndex: number): void {
  if (drag.consumeClick()) return
  if (!store.placeLetterInFirstEmpty(letterIndex)) return
  playSound('select')
  void focusNextLetter()
}

function tapSlot(slotIndex: number): void {
  if (drag.consumeClick()) return
  store.removeFromSlot(slotIndex)
  void focusNextLetter()
}

function dropLetter(source: LetterDragSource, target: LetterDropTarget | null): void {
  if (target?.kind === 'slot') {
    if (store.placeLetterAt(source.letterIndex, target.index)) playSound('select')
    return
  }
  if (target?.kind === 'bank' && source.fromSlot !== null) {
    store.removeFromSlot(source.fromSlot)
  }
}

async function submit(): Promise<void> {
  const res = await store.submitStep()
  if (res) playSound(res.correct ? 'correct' : 'wrong')
}

// Кнопка «Проверить» сменяется на «Дальше», буквы — новым словом: без переноса фокус терялся бы
watch(() => store.isStepChecked && !store.isLocked, (canAdvance) => {
  if (canAdvance) focusInPlace(footer.value?.querySelector('button'))
}, { flush: 'post' })

watch(() => store.currentIndex, () => focusInPlace(progress.value), { flush: 'post' })

function onKeydown(event: KeyboardEvent): void {
  if (store.isLocked || event.ctrlKey || event.metaKey || event.altKey) return
  if (isDialogOpen()) return
  const target = event.target instanceof HTMLElement ? event.target : null
  if (target?.closest('input, textarea, select') !== null) return

  if (event.key === 'Backspace' && !store.isStepChecked) {
    if (store.removeLastLetter()) event.preventDefault()
    return
  }
  if (event.key === 'Enter' && target?.closest('button, a') === null) {
    if (store.isStepChecked) {
      event.preventDefault()
      void store.advance()
    } else if (store.canSubmitStep) {
      event.preventDefault()
      void submit()
    }
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.anagram-board {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 16px;
  padding-top: 8px;

  @include tablet {
    gap: 20px;
    padding-top: 0;
  }
}

.anagram-board__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.anagram-board__progress {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  font-weight: 600;
}

.anagram-board__center {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  width: 100%;
}

.anagram-board__stage {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  padding: 12px 0;

  @include tablet {
    gap: 28px;
  }
}

.anagram-board__hint {
  max-width: 640px;
  margin: 0;
  padding: 14px 20px;
  border-radius: var(--radius-m);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-divider);
  color: var(--g-text);
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;

  @include tablet {
    font-size: var(--text-xl);
    padding: 16px 24px;
  }
}

.anagram-board__slots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  width: 100%;

  @include tablet {
    gap: 10px;
  }

  @include desktop {
    gap: 12px;
  }
}

.anagram-board__slot {
  display: grid;
  place-items: center;
  width: 44px;
  height: 50px;
  padding: 0;
  border: 2px dashed var(--g-divider);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    transform 0.12s ease;

  @include tablet {
    width: 56px;
    height: 62px;
    font-size: var(--text-2xl);
  }

  @include desktop {
    width: 64px;
    height: 70px;
    font-size: var(--text-3xl);
  }

  &:not(:disabled) {
    cursor: grab;
  }
}

.anagram-board__slot--filled {
  border-style: solid;
  border-color: var(--g-accent);
  background: var(--g-surface);
}

.anagram-board__slot--over {
  border-style: solid;
  border-color: var(--g-accent);
  box-shadow: 0 0 0 2px var(--g-accent);
}

.anagram-board__slot--ghost {
  opacity: 0.25;
}

.anagram-board__slot--in-place {
  border-style: solid;
  border-color: var(--g-ok);
  box-shadow: 0 0 0 2px var(--g-ok);
}

.anagram-board__slot--ok {
  border-style: solid;
  border-color: var(--g-ok);
  background: var(--g-ok-soft);
}

.anagram-board__slot--wrong {
  border-style: solid;
  border-color: var(--g-bad);
  background: var(--g-bad-soft);
}

.anagram-board__feedback {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border: 2px solid var(--g-ok);
  border-radius: var(--radius-m);
  background: var(--g-ok-soft);
  color: var(--g-text);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.35;
}

.anagram-board__feedback--wrong {
  border-color: var(--g-bad);
  background: var(--g-bad-soft);
}

.anagram-board__feedback-mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--g-ok);
  color: var(--g-on-ok);
  font-size: var(--text-s);
  line-height: 1;

  .anagram-board__feedback--wrong & {
    background: var(--g-bad);
    color: var(--g-on-bad);
  }
}

.anagram-board__bank {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 76px;
  padding: 14px;
  border: 2px solid var(--g-divider);
  border-radius: var(--radius-l);
  background: var(--g-surface);
  transition: border-color 0.15s ease;

  @include tablet {
    max-width: 680px;
    padding: 18px 20px;
  }
}

.anagram-board__bank--over {
  border-color: var(--g-accent);
}

.anagram-board__letters {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include tablet {
    gap: 10px;
  }
}

.anagram-board__letter-item {
  display: flex;
}

.anagram-board__tile {
  display: grid;
  place-items: center;
  width: 44px;
  height: 50px;
  padding: 0;
  border: 2px solid var(--g-divider);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    border-color 0.15s ease,
    transform 0.12s ease,
    opacity 0.15s ease;

  @include tablet {
    width: 54px;
    height: 60px;
    font-size: var(--text-2xl);
  }

  @include desktop {
    width: 60px;
    height: 66px;
    font-size: var(--text-3xl);
  }

  &:active:not(:disabled) {
    cursor: grabbing;
    transform: scale(0.95);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.anagram-board__tile--ghost {
  opacity: 0.25;
}

.anagram-board__clear {
  min-height: 44px;
  padding: 6px 14px;
  border: 1px solid var(--g-divider);
  border-radius: var(--radius-s);
  background: transparent;
  color: var(--g-muted);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
}

.anagram-board__footer {
  display: flex;
  justify-content: center;
  margin-top: auto;
  padding-top: 8px;
  transition: opacity 0.3s ease;

  &--waiting {
    visibility: hidden;
    opacity: 0;
  }
}

.anagram-board__action {
  @include play-action;

  width: 100%;
  min-height: 54px;
  font-size: var(--text-l);

  @include tablet {
    width: auto;
    min-width: 240px;
    padding-inline: 32px;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.anagram-board__lifted {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-drag-chip);
  pointer-events: none;
  display: grid;
  place-items: center;
  height: 56px;
  border: 2px solid var(--g-accent);
  border-radius: var(--radius-m);
  background: var(--g-hand);
  color: var(--color-white);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  box-shadow: 0 12px 28px rgb(0 0 0 / 0.25);
}
</style>
