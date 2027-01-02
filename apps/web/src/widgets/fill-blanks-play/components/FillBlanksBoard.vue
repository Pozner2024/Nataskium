<template>
  <div class="fill-blanks-board">
    <!-- Задание и подсказки остаются для экранного диктора и фокуса, на экране их нет -->
    <div class="fill-blanks-board__intro fill-blanks-board__sr-only">
      <h1 ref="heading" class="fill-blanks-board__task" tabindex="-1">{{ t('fillBlanksPlay.task') }}</h1>
      <p class="fill-blanks-board__hint fill-blanks-board__hint--tray">{{ t('fillBlanksPlay.hint') }}</p>
      <p class="fill-blanks-board__hint fill-blanks-board__hint--column">{{ t('fillBlanksPlay.hintWide') }}</p>
      <p class="fill-blanks-board__alt">{{ t('fillBlanksPlay.alt') }}</p>
    </div>

    <EntranceCard
      class="fill-blanks-board__card"
      items=".fill-blanks-board__tray, .fill-blanks-board__passage"
      @entering="store.holdClock()"
      @landed="onLanded"
    >
      <div class="fill-blanks-board__layout">
        <div
          ref="tray"
          class="fill-blanks-board__tray"
          :class="{ 'fill-blanks-board__tray--over': isReturning, 'fill-blanks-board__tray--empty': store.pool.length === 0 }"
          :style="{ '--tray-hold': trayHold }"
        >
          <div class="fill-blanks-board__tray-head">
            <p v-if="isReturning" class="fill-blanks-board__tray-title fill-blanks-board__tray-title--return">
              {{ t('fillBlanksPlay.returnHere') }}
            </p>
            <p v-else-if="store.isComplete" class="fill-blanks-board__done">{{ t('fillBlanksPlay.allPlaced') }}</p>
            <template v-else>
              <p id="fill-blanks-tray-title" class="fill-blanks-board__tray-title">{{ t('fillBlanksPlay.trayTitle') }}</p>
              <p class="fill-blanks-board__tray-count">
                {{ t('fillBlanksPlay.leftToPlace', { count: store.pool.length }) }}<template v-if="canScrollPool"> · {{ t('fillBlanksPlay.scrollHint') }}</template>
              </p>
            </template>
            <PlayTimerPortal>
              <PlayTimer class="fill-blanks-board__timer" :mode="store.timer.mode" />
            </PlayTimerPortal>
          </div>

          <!-- Запасной путь без перетаскивания: выбранное в пропуске слово возвращается в банк -->
          <button v-if="pickedPlacement !== null" class="fill-blanks-board__return" type="button" @click="removeAt(pickedPlacement)">
            {{ t('fillBlanksPlay.removeLabel', { word: wordText(store.picked) ?? '' }) }}
          </button>
          <ul v-if="store.pool.length > 0" ref="pool" class="fill-blanks-board__pool" aria-labelledby="fill-blanks-tray-title">
            <li v-for="word in store.pool" :key="word" class="fill-blanks-board__pool-item">
              <WordChip
                :text="store.words[word] ?? ''"
                :picked="store.picked === word"
                :ghost="drag.dragged.value?.word === word"
                :disabled="store.isLocked"
                @pointerdown="drag.startPress($event, { word, from: null })"
                @click="tapWord(word)"
              />
            </li>
          </ul>

          <button
            v-show="store.isComplete"
            ref="trayCheck"
            class="fill-blanks-board__check fill-blanks-board__check--tray"
            type="button"
            :disabled="!store.canCheck"
            @click="store.check()"
          >
            {{ t('fillBlanksPlay.check') }}
          </button>
        </div>

        <div class="fill-blanks-board__passage" role="region" :aria-label="t('fillBlanksPlay.textLabel')">
          <p class="fill-blanks-board__passage-text">
            <template v-for="(segment, index) in store.segments" :key="index">
              <template v-if="segment">{{ segment }}</template>
              <BlankSlot
                v-if="index < store.words.length"
                :ref="(slot) => setSlot(index, slot)"
                :number="index + 1"
                :placed="wordText(store.placements[index] ?? null)"
                :picked="wordText(store.picked)"
                :placed-picked="store.picked !== null && store.placements[index] === store.picked"
                :armed="drag.dragged.value !== null"
                :over="isOver(index)"
                :over-word="drag.dragged.value ? wordText(drag.dragged.value.word) : null"
                :ghost="drag.dragged.value?.from === index"
                :disabled="store.isLocked"
                @place="tapBlank(index)"
                @chip-press="pressPlaced($event, index)"
                @chip-click="tapPlaced(index)"
                @remove="removeAt(index)"
              />
            </template>
          </p>
        </div>
      </div>
    </EntranceCard>

    <!-- Сколько пропусков заполнено — внизу по центру, под заданием; название задания и полоса прогресса не показываются -->
    <p class="fill-blanks-board__counter" :class="{ 'fill-blanks-board__counter--waiting': !landed }">
      <span class="fill-blanks-board__progress" aria-hidden="true">{{ store.placedCount }} / {{ total }}</span>
      <span class="fill-blanks-board__sr-only">{{ t('fillBlanksPlay.progress', { placed: store.placedCount, total }) }}</span>
    </p>

    <p class="fill-blanks-board__sr-only" aria-live="polite">{{ announcement }}</p>

    <!-- Широкий экран: «Проверить» в нижней полосе -->
    <div ref="footer" class="fill-blanks-board__footer" :class="{ 'fill-blanks-board__footer--waiting': !landed }">
      <div class="fill-blanks-board__footer-inner">
        <p v-if="store.isComplete" class="fill-blanks-board__done">{{ t('fillBlanksPlay.allPlaced') }}</p>
        <p v-else class="fill-blanks-board__footer-status">{{ t('fillBlanksPlay.leftToPlace', { count: store.pool.length }) }}</p>
        <button
          ref="footerCheck"
          class="fill-blanks-board__check fill-blanks-board__check--footer"
          type="button"
          :disabled="!store.canCheck"
          @click="store.check()"
        >
          {{ t('fillBlanksPlay.check') }}
        </button>
      </div>
    </div>

    <WordChip
      v-if="drag.dragged.value"
      class="fill-blanks-board__lifted"
      :style="liftedStyle"
      :text="wordText(drag.dragged.value.word) ?? ''"
      lifted
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, PLAYER_SCROLL_KEY, PlayTimer, PlayTimerPortal, usePlayerSound } from '@/features/play-session'
import { focusInPlace, isDialogOpen } from '@/shared'
import { useFillBlanksPlayStore } from '../store'
import type { DropTarget, PlaceOutcome } from '../types'
import { useFillBlanksDrag, type DragSource } from '../useFillBlanksDrag'
import BlankSlot from './BlankSlot.vue'
import WordChip from './WordChip.vue'

type SlotInstance = InstanceType<typeof BlankSlot>

const { t } = useI18n()
const store = useFillBlanksPlayStore()
const heading = useTemplateRef<HTMLElement>('heading')
const tray = useTemplateRef<HTMLElement>('tray')
const pool = useTemplateRef<HTMLElement>('pool')
const trayCheck = useTemplateRef<HTMLButtonElement>('trayCheck')
const footerCheck = useTemplateRef<HTMLButtonElement>('footerCheck')
const footer = useTemplateRef<HTMLElement>('footer')
const scrollContainer = inject(PLAYER_SCROLL_KEY, null)
const slots = ref<(SlotInstance | null)[]>([])
const announcement = ref('')
const canScrollPool = ref(false)

const total = computed(() => store.blankCount)

const drag = useFillBlanksDrag({
  tray,
  footer,
  scrollContainer,
  scrollZone,
  blanks: () => store.words.map((_, index) => slots.value[index]?.root ?? null),
  isLocked: computed(() => store.isLocked),
  onLift: (source) => {
    store.clearPick()
    announce(t('fillBlanksPlay.announce.lifted', { word: wordText(source.word) ?? '' }))
  },
  onDrop: dropWord,
})

const isReturning = computed(() => (drag.dragged.value?.from ?? null) !== null && drag.over.value?.kind === 'tray')
const liftedStyle = computed(() => {
  const chip = drag.dragged.value
  if (!chip) return {}
  const x = drag.pointer.value.x - chip.offset.x
  const y = drag.pointer.value.y - chip.offset.y
  return {
    '--lift-x': `${x}px`,
    '--lift-y': `${y}px`,
    width: `${chip.width}px`,
  }
})

// Выбранное слово уже стоит в пропуске: его можно вернуть в банк кнопкой в лотке
const pickedPlacement = computed(() => {
  if (store.picked === null) return null
  const index = store.placements.indexOf(store.picked)
  return index === -1 ? null : index
})

// «Проверить» две: в лотке (телефон) и в нижней полосе (широкий экран); видна одна из них
function focusCheck(): void {
  const visible = [trayCheck.value, footerCheck.value].find((button) => button && button.getClientRects().length > 0)
  ;(visible ?? trayCheck.value)?.focus({ preventScroll: true })
}

// Широкий экран: слова слева, поэтому полоса автопрокрутки — от верха слота до нижней полосы «Проверить».
// Телефон: от низа липкого лотка до низа области прокрутки
function scrollZone(): { top: number; bottom: number } {
  const area = scrollContainer?.value?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }
  const footerRect = footer.value?.getBoundingClientRect()
  if (footerRect && footerRect.height > 0) return { top: area.top, bottom: footerRect.top }
  return { top: tray.value?.getBoundingClientRect().bottom ?? 0, bottom: area.bottom }
}

function wordText(word: number | null): string | null {
  return word === null ? null : (store.words[word] ?? null)
}

function setSlot(index: number, slot: Element | ComponentPublicInstance | null): void {
  slots.value[index] = slot as SlotInstance | null
}

function isOver(index: number): boolean {
  const target = drag.over.value
  return target?.kind === 'blank' && target.index === index
}

// Одинаковый текст подряд живая область не перечитывает: сначала очищаем
async function announce(text: string): Promise<void> {
  announcement.value = ''
  await nextTick()
  announcement.value = text
}

function announcePlaced(wordIndex: number, blankIndex: number, outcome: PlaceOutcome): void {
  playSound('select')
  const word = wordText(wordIndex) ?? ''
  if (store.isComplete) {
    void announce(t('fillBlanksPlay.announce.allPlaced'))
    return
  }
  if (outcome.replaced !== null) {
    void announce(
      t('fillBlanksPlay.announce.replaced', {
        word,
        number: blankIndex + 1,
        replaced: wordText(outcome.replaced) ?? '',
      }),
    )
    return
  }
  void announce(t('fillBlanksPlay.announce.placed', { word, number: blankIndex + 1, left: store.pool.length }))
}

// Запасной путь: после постановки — следующий пустой пропуск, после последнего — «Проверить»
function nextFocusTarget(after: number): (() => void) | null {
  const count = store.blankCount
  for (let step = 1; step <= count; step += 1) {
    const index = (after + step) % count
    if (store.placements[index] === null) return () => slots.value[index]?.focus()
  }
  return focusCheck
}

async function placeByTap(wordIndex: number, blankIndex: number): Promise<void> {
  const outcome = store.placeWord(wordIndex, blankIndex)
  if (outcome === null) return
  announcePlaced(wordIndex, blankIndex, outcome)
  const focusNext = nextFocusTarget(blankIndex)
  await nextTick()
  focusNext?.()
}

function tapWord(wordIndex: number): void {
  if (drag.consumeClick()) return
  store.pickWord(wordIndex)
  const word = wordText(wordIndex) ?? ''
  void announce(store.picked === wordIndex ? t('fillBlanksPlay.announce.picked', { word }) : t('fillBlanksPlay.announce.cancelled'))
}

function tapBlank(blankIndex: number): void {
  if (store.picked === null) return
  void placeByTap(store.picked, blankIndex)
}

// Тап по поставленному слову: при выбранном другом — замена, иначе слово выбирается, чтобы перенести его
function tapPlaced(blankIndex: number): void {
  if (drag.consumeClick()) return
  const placed = store.placements[blankIndex] ?? null
  if (placed === null) return
  if (store.picked !== null && store.picked !== placed) {
    void placeByTap(store.picked, blankIndex)
    return
  }
  tapWord(placed)
}

async function removeAt(blankIndex: number): Promise<void> {
  const word = store.returnBlankWord(blankIndex)
  if (word === null) return
  void announce(t('fillBlanksPlay.announce.returned', { word: wordText(word) ?? '' }))
  await nextTick()
  slots.value[blankIndex]?.focus()
}

function pressPlaced(event: PointerEvent, blankIndex: number): void {
  const word = store.placements[blankIndex] ?? null
  if (word !== null) drag.startPress(event, { word, from: blankIndex })
}

// Кнопка или плитка с фокусом после броска исчезнет: фокус, как и с клавиатуры, переходит в пустое место
function willLoseFocus(from: number | null): boolean {
  const active = document.activeElement
  if (active === null || active === document.body) return false
  const isCheck = active === trayCheck.value || active === footerCheck.value
  return isCheck || (from !== null && Boolean(slots.value[from]?.root?.contains(active)))
}

async function dropWord(source: DragSource, target: DropTarget | null): Promise<void> {
  const losesFocus = willLoseFocus(source.from)
  if (target?.kind === 'blank') {
    const outcome =
      source.from !== null
        ? store.moveBlankWord(source.from, target.index)
        : store.placeWord(source.word, target.index)
    if (outcome === null) return
    announcePlaced(source.word, target.index, outcome)
    const focusNext = store.isComplete ? focusCheck : losesFocus ? nextFocusTarget(target.index) : null
    await nextTick()
    focusNext?.()
    return
  }
  if (target?.kind === 'tray' && source.from !== null && store.returnBlankWord(source.from) !== null) {
    void announce(t('fillBlanksPlay.announce.returned', { word: wordText(source.word) ?? '' }))
    if (!losesFocus) return
    await nextTick()
    slots.value[source.from]?.focus()
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || store.picked === null || drag.dragged.value !== null || isDialogOpen()) return
  store.clearPick()
  void announce(t('fillBlanksPlay.announce.cancelled'))
}

// Телефон: «Проверить» встаёт на место ряда слов. Лоток не становится ниже, и задание под пальцем не сдвигается.
// Наблюдатель срабатывает до обновления DOM, поэтому высота ещё прежняя
const trayHold = ref<string>()
watch(
  () => store.isComplete,
  (isComplete) => {
    // На широком экране и на боку слова стоят колонкой: её высота после поворота полосе не подходит
    const isPinnedOnTop = (footer.value?.getClientRects().length ?? 0) === 0
    trayHold.value = isComplete && isPinnedOnTop && tray.value ? `${tray.value.getBoundingClientRect().height}px` : undefined
  },
)

function measurePool(): void {
  const element = pool.value
  canScrollPool.value = element !== null && element.scrollWidth > element.clientWidth
}

watch(
  () => store.pool.length,
  async () => {
    await nextTick()
    measurePool()
  },
)

// Вылет (тема интро) не съедает время задания: отсчёт с приземления, фокус на задании после него (ADR 0015)
const landed = ref(false)
const playSound = usePlayerSound()

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  focusInPlace(heading.value)
}

onMounted(() => {
  measurePool()
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', measurePool)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', measurePool)
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

$footer-height: 88px;
$footer-height-landscape: 70px;
$words-top-landscape: 8px;
$words-top: 16px;
$board-max-width: 1600px;

.fill-blanks-board {
  display: flex;
  flex: 1;
  flex-direction: column;
  color: var(--g-text);
}

.fill-blanks-board__intro,
.fill-blanks-board__card,
.fill-blanks-board__layout,
.fill-blanks-board__footer-inner {
  @include desktop {
    width: 100%;
    max-width: $board-max-width;
    margin-inline: auto;
  }
}

.fill-blanks-board__card {
  @include tablet-or-phone-landscape {
    margin-top: auto;
  }
}

.fill-blanks-board__counter {
  display: flex;
  justify-content: center;
  margin: 20px 0 0;
  transition: opacity 0.3s ease;

  @include tablet-or-phone-landscape {
    margin-bottom: auto;
  }

  // Пока задание вылетает, счётчика не видно: он проявляется вместе с карточкой
  &--waiting {
    visibility: hidden;
    opacity: 0;
  }
}

.fill-blanks-board__progress {
  flex: none;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-line);
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}

.fill-blanks-board__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.fill-blanks-board__layout {
  @include tablet-or-phone-landscape {
    --words-width: 170px;

    display: grid;
    grid-template-columns: var(--words-width) minmax(0, 1fr);
    gap: 0 16px;
    align-items: start;
    padding: 12px 0 16px;
    margin-bottom: auto;
  }

  @include desktop {
    --words-width: 260px;

    gap: 0 24px;
  }
}

// Телефон: лоток прилипает к верху области прокрутки, слова на виду, сколько ни листай текст.
// Широкий экран: колонка банка слов слева (по образцу), липнет к верху слота и листается сама
.fill-blanks-board__tray {
  position: sticky;
  top: var(--play-sticky-top, var(--header-height));
  z-index: var(--z-fill-blanks-tray);
  min-height: var(--tray-hold, auto);
  margin: 16px var(--entrance-bleed, calc(-1 * var(--gutter))) 8px;
  padding: 10px 0 12px;
  border-bottom: 1px solid var(--g-line);
  border-radius: 0 0 var(--radius-l) var(--radius-l);
  background: var(--g-sticky);
  box-shadow: 0 10px 24px rgb(0 0 0 / 0.3);

  @include tablet-or-phone-landscape {
    top: $words-top;
    max-height: calc(var(--player-slot-height, 100vh) - #{$words-top * 2} - #{$footer-height});
    max-height: calc(var(--player-slot-height, 100dvh) - #{$words-top * 2} - #{$footer-height});
    align-self: stretch;
    min-height: auto;
    margin: 0;
    padding: 10px 8px;
    overflow-y: auto;
    border-bottom: 0;
    border-radius: var(--radius-l);
    background: var(--g-surface);
    box-shadow: inset 0 0 0 1px var(--g-divider);
    scrollbar-width: thin;
  }

  @include phone-landscape {
    top: $words-top-landscape;
    max-height: calc(var(--player-slot-height, 100vh) - #{$words-top-landscape * 2} - #{$footer-height-landscape});
    max-height: calc(var(--player-slot-height, 100dvh) - #{$words-top-landscape * 2} - #{$footer-height-landscape});
  }
}

.fill-blanks-board__tray--over {
  border-bottom: 3px solid var(--g-accent);
  background:
    linear-gradient(var(--g-accent-soft), var(--g-accent-soft)),
    var(--g-sticky);

  @include tablet-or-phone-landscape {
    border-bottom: 0;
    box-shadow: inset 0 0 0 3px var(--g-accent);
  }
}

.fill-blanks-board__tray-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-height: 24px;
  padding: 0 var(--gutter);

  @include tablet-or-phone-landscape {
    min-height: 0;
    padding: 0 4px;

    &:has(.fill-blanks-board__tray-title--return, .fill-blanks-board__done) {
      margin-bottom: 10px;
    }
  }
}

.fill-blanks-board__tray-title {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;

  &--return {
    position: static;
    width: auto;
    height: auto;
    margin: 0;
    overflow: visible;
    clip-path: none;
    white-space: normal;
    color: var(--g-text);
    font-size: var(--text-m);
    font-weight: 700;
    letter-spacing: 0;
    text-transform: none;
  }
}

.fill-blanks-board__tray-count {
  min-width: 0;
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.3;

  @include tablet-or-phone-landscape {
    display: none;
  }
}

.fill-blanks-board__tray-head .fill-blanks-board__timer {
  flex: none;
  margin: 0 0 0 auto;
}

.fill-blanks-board__done {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: var(--text-m);
  font-weight: 700;

  &::before {
    content: '✓';
    content: '✓' / '';
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--g-ok);
    color: var(--g-on-ok);
    font-size: var(--text-m);
  }

  // В рамке темы строка бывает в две: вместе с «Проверить» она не выше счётчика с рядом слов
  .fill-blanks-board__tray & {
    gap: 8px;
    font-size: var(--text-s);
    line-height: 1.15;

    &::before {
      width: 24px;
      height: 24px;
      font-size: var(--text-s);
    }

    @include tablet-or-phone-landscape {
      gap: 10px;
      font-size: var(--text-m);
      line-height: inherit;

      &::before {
        width: 28px;
        height: 28px;
        font-size: var(--text-m);
      }
    }
  }
}

.fill-blanks-board__return {
  @include play-secondary;

  width: calc(100% - 2 * var(--gutter));
  margin: 10px var(--gutter) 0;
  font-size: var(--text-m);
  text-align: center;

  @include tablet-or-phone-landscape {
    width: 100%;
    margin: 0 0 10px;
    padding: 8px 10px;
  }
}

// Телефон: одна строка, лишнее уходит вправо — видна часть следующей плитки
.fill-blanks-board__pool {
  display: flex;
  align-items: stretch;
  gap: 10px;
  margin: 8px 0 0;
  padding: 2px var(--gutter) 6px;
  overflow-x: auto;
  list-style: none;
  scroll-padding-inline: var(--gutter);
  scrollbar-width: none;

  @include tablet-or-phone-landscape {
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    overflow: visible;
  }
}

.fill-blanks-board__pool-item {
  display: flex;
  flex: none;
  max-width: 280px;

  @include tablet-or-phone-landscape {
    max-width: none;

    :deep(.word-chip) {
      min-height: 46px;
      padding: 8px 10px 8px 8px;
      font-size: var(--text-m);
    }
  }

  @include desktop {
    :deep(.word-chip) {
      min-height: 50px;
      font-size: var(--text-l);
    }
  }

  // Слова стоят колонкой слева от клеток: свайп вверх-вниз листает её, вбок — берёт слово
  @include phone-landscape {
    :deep(.word-chip) {
      touch-action: pan-y;
    }
  }
}

.fill-blanks-board__check {
  @include play-action;
}

.fill-blanks-board__check--tray {
  width: calc(100% - 2 * var(--gutter));
  min-height: 48px;
  // Вместе со строкой «…на местах» не выше ряда слов, который кнопка сменяет
  margin: 8px var(--gutter) 0;

  @include tablet-or-phone-landscape {
    display: none;
  }
}

.fill-blanks-board__passage {
  margin-top: 8px;
  padding: 16px;
  border-radius: var(--radius-l);
  background: var(--g-surface);
  box-shadow: inset 0 0 0 1px var(--g-divider);

  @include tablet-or-phone-landscape {
    margin-top: 0;
    padding: 20px 24px;
  }

  @include desktop {
    padding: 24px 28px;
  }
}

.fill-blanks-board__passage-text {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 2.5;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  @include hyphenate-long-words;

  @include tablet-or-phone-landscape {
    font-size: var(--text-l);
    line-height: 2.4;
  }

  @include desktop {
    font-size: var(--text-xl);
  }
}

// Нижняя полоса на широком экране липнет к низу слота
.fill-blanks-board__footer {
  display: none;

  @include tablet-or-phone-landscape {
    position: sticky;
    bottom: calc(-1 * var(--player-controls-clearance, 0px));
    z-index: var(--z-fill-blanks-tray);
    display: block;
    margin: 0 calc(-1 * var(--player-pad-end, 0px)) calc(-1 * var(--player-controls-clearance, 0px))
      calc(-1 * var(--player-pad-start, 0px));
    padding: 14px var(--player-controls-room, 0px) 14px var(--player-pad-start, 0px);
    border-top: 1px solid var(--g-line);
    background: var(--g-sticky);
    box-shadow: 0 -8px 20px rgb(0 0 0 / 0.25);
    transition: opacity 0.3s ease;
  }

  @include phone-landscape {
    padding-block: 6px;
  }

  &--waiting {
    visibility: hidden;
    opacity: 0;
  }
}

.fill-blanks-board__footer-inner {
  display: flex;
  align-items: center;
  gap: 16px;
}

.fill-blanks-board__footer-status {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-m);
  font-weight: 600;
}

.fill-blanks-board__check--footer {
  width: auto;
  min-width: 220px;
  margin-left: auto;
}

.fill-blanks-board__lifted {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-drag-chip);
  max-width: 280px;
  will-change: transform;
}
</style>
