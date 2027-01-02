<template>
  <div class="rank-order-board">
    <p class="rank-order-board__sr-only" aria-live="polite">{{ moveMessage }}</p>
    <PlayTimerPortal v-if="store.timer.mode !== 'none'">
      <PlayTimer :mode="store.timer.mode" />
    </PlayTimerPortal>

    <EntranceCard
      items=".rank-order-board__prompt, .rank-order-board__endpoint, .rank-order-board__card"
      @entering="store.holdClock()"
      @landed="onLanded"
    >
      <p v-if="store.prompt" ref="promptRef" class="rank-order-board__prompt" tabindex="-1">{{ store.prompt }}</p>

    <div class="rank-order-board__scale">
      <p v-if="store.startLabel" class="rank-order-board__endpoint rank-order-board__endpoint--start">
        <span class="rank-order-board__endpoint-dot" aria-hidden="true">1</span>
        <span>{{ store.startLabel }}</span>
      </p>

      <ol ref="listRef" class="rank-order-board__list" tabindex="-1" :aria-label="t('rankOrderPlay.listLabel')">
        <li
          v-for="(item, index) in store.items"
          :key="item.text"
          class="rank-order-board__card"
          :class="{
            'rank-order-board__card--dragging': dragIndex === index,
            'rank-order-board__card--correct': positionState(index) === 'correct',
            'rank-order-board__card--wrong': positionState(index) === 'wrong',
          }"
          :style="dragIndex === index ? { transform: `translateY(${dragOffsetY}px)` } : undefined"
          @pointerdown="startDrag($event, index)"
        >
          <span class="rank-order-board__handle" aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <circle cx="5.5" cy="3.5" r="1.4" />
              <circle cx="10.5" cy="3.5" r="1.4" />
              <circle cx="5.5" cy="8" r="1.4" />
              <circle cx="10.5" cy="8" r="1.4" />
              <circle cx="5.5" cy="12.5" r="1.4" />
              <circle cx="10.5" cy="12.5" r="1.4" />
            </svg>
          </span>

          <img
            v-if="item.imageUrl && !brokenImages[item.text]"
            class="rank-order-board__thumb"
            :src="item.imageUrl"
            alt=""
            draggable="false"
            @error="brokenImages[item.text] = true"
          >

          <span class="rank-order-board__text">{{ item.text }}</span>

          <span
            v-if="positionState(index) !== null"
            class="rank-order-board__badge"
            :class="`rank-order-board__badge--${positionState(index)}`"
            role="img"
            :aria-label="positionState(index) === 'correct' ? t('rankOrderPlay.correctPosition') : t('rankOrderPlay.wrongPosition')"
          >
            {{ positionState(index) === 'correct' ? '✓' : '✕' }}
          </span>

          <div class="rank-order-board__arrows">
            <button
              class="rank-order-board__arrow"
              type="button"
              :disabled="index === 0 || isLocked"
              :aria-label="t('rankOrderPlay.moveUp', { text: item.text })"
              @click="moveByArrow(index, index - 1, $event)"
            >
              ↑
            </button>
            <button
              class="rank-order-board__arrow"
              type="button"
              :disabled="index === store.items.length - 1 || isLocked"
              :aria-label="t('rankOrderPlay.moveDown', { text: item.text })"
              @click="moveByArrow(index, index + 1, $event)"
            >
              ↓
            </button>
          </div>
        </li>
      </ol>

      <p v-if="store.endLabel" class="rank-order-board__endpoint rank-order-board__endpoint--end">
        <span class="rank-order-board__endpoint-dot" aria-hidden="true">{{ store.items.length }}</span>
        <span>{{ store.endLabel }}</span>
      </p>
    </div>
    </EntranceCard>

    <p v-if="summaryMessage" class="rank-order-board__summary" role="status">
      {{ summaryMessage }}
    </p>

    <p v-if="store.isOrderFrozen" role="status">{{ t('play.timer.timeUp') }}</p>
    <div v-if="store.checkError" class="rank-order-board__error" role="alert">
      <p>{{ store.checkError === 'changed' ? t('rankOrderPlay.changed') : t('rankOrderPlay.checkError') }}</p>
      <button v-if="store.checkError === 'changed'" class="rank-order-board__restart" type="button" @click="store.restart()">
        {{ t('play.restart') }}
      </button>
    </div>

    <div v-if="store.checkError !== 'changed'" class="rank-order-board__actions" :class="{ 'rank-order-board__actions--waiting': !landed }">
      <button
        class="rank-order-board__check"
        type="button"
        :disabled="store.isChecking || store.isCompleting"
        @click="submit"
      >
        {{ actionLabel }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, keepArrowFocus, PlayTimer, PlayTimerPortal, usePlayerMove } from '@/features/play-session'
import { focusInPlace } from '@/shared'
import { useRankOrderPlayStore } from '../store'

const { t } = useI18n()
const store = useRankOrderPlayStore()
const onMoved = usePlayerMove()
const listRef = useTemplateRef<HTMLOListElement>('listRef')
const promptRef = useTemplateRef<HTMLElement>('promptRef')
const brokenImages = ref<Record<string, boolean>>({})
const landed = ref(false)

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  focusInPlace(promptRef.value ?? listRef.value)
}

const moveMessage = ref('')

function moveByArrow(from: number, to: number, event: Event): void {
  const text = store.items[from]?.text ?? ''
  store.moveItem(from, to)
  moveMessage.value = t('rankOrderPlay.movedTo', { text, place: to + 1, total: store.items.length })
  void keepArrowFocus(event)
  onMoved()
}

const dragIndex = ref<number | null>(null)
const dragOffsetY = ref(0)
let activePointerId: number | null = null
let dragStartIndex = 0
let dragStartY = 0

const isLocked = computed(() => store.isChecking || store.isCompleting || store.isOrderFrozen)

const actionLabel = computed(() => {
  if (store.isOrderFrozen) return store.isChecking ? t('rankOrderPlay.finishing') : t('play.retry')
  if (store.isSingleAnswer && !store.showAnswers) {
    return store.isChecking ? t('rankOrderPlay.finishing') : t('rankOrderPlay.finish')
  }
  return store.isChecking ? t('rankOrderPlay.checking') : t('rankOrderPlay.check')
})

function submit(): void {
  if (store.isSingleAnswer) void store.finish()
  else void store.check()
}

function positionState(index: number): 'correct' | 'wrong' | null {
  const flags = store.correctPositions
  if (flags === null || flags[index] === undefined) return null
  return flags[index] ? 'correct' : 'wrong'
}

const summaryMessage = computed(() => {
  if (store.correctPositions === null) return ''
  if (store.correctCount === store.items.length) return ''
  return t('rankOrderPlay.checkedSummary', {
    correct: store.correctCount,
    total: store.items.length,
  })
})

function startDrag(event: PointerEvent, index: number): void {
  if (isLocked.value || activePointerId !== null || event.button !== 0) return
  const target = event.target as HTMLElement | null
  if (target?.closest('.rank-order-board__arrow') !== null) return
  // Пальцем карточку берут только за точки: свайп по остальной карточке листает задание
  const isFinger = event.pointerType === 'touch' || event.pointerType === 'pen'
  if (isFinger && target.closest('.rank-order-board__handle') === null) return
  event.preventDefault()
  dragStartIndex = index
  dragIndex.value = index
  dragOffsetY.value = 0
  activePointerId = event.pointerId
  dragStartY = event.clientY

  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragEnd)
}

function onDragMove(event: PointerEvent): void {
  if (isLocked.value || activePointerId !== event.pointerId || dragIndex.value === null) return
  const list = listRef.value
  if (list === null) return

  dragOffsetY.value = event.clientY - dragStartY
  const children = Array.from(list.children) as HTMLElement[]
  const current = dragIndex.value
  const currentEl = children[current]
  if (currentEl === undefined) return

  const currentRect = currentEl.getBoundingClientRect()
  const currentCenterY = currentRect.top + currentRect.height / 2

  if (current > 0) {
    const prevEl = children[current - 1]
    if (prevEl !== undefined) {
      const prevRect = prevEl.getBoundingClientRect()
      const prevCenterY = prevRect.top + prevRect.height / 2
      if (currentCenterY < prevCenterY) {
        const step = currentEl.offsetTop - prevEl.offsetTop
        store.moveItem(current, current - 1)
        dragIndex.value = current - 1
        dragStartY -= step
        dragOffsetY.value = event.clientY - dragStartY
        return
      }
    }
  }

  if (current < children.length - 1) {
    const nextEl = children[current + 1]
    if (nextEl !== undefined) {
      const nextRect = nextEl.getBoundingClientRect()
      const nextCenterY = nextRect.top + nextRect.height / 2
      if (currentCenterY > nextCenterY) {
        const step = nextEl.offsetTop - currentEl.offsetTop
        store.moveItem(current, current + 1)
        dragIndex.value = current + 1
        dragStartY += step
        dragOffsetY.value = event.clientY - dragStartY
      }
    }
  }
}

function cleanupDragListeners(): void {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
}

function onDragEnd(event: PointerEvent): void {
  if (activePointerId !== event.pointerId) return
  cleanupDragListeners()
  activePointerId = null
  if (dragIndex.value !== dragStartIndex) onMoved()
  dragIndex.value = null
  dragOffsetY.value = 0
}

onBeforeUnmount(cleanupDragListeners)
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.rank-order-board {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  margin: auto 0;
  padding: 6px 4px 12px;

  @include tablet {
    gap: 16px;
    padding: 8px 0 12px;
  }
}

.rank-order-board__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.rank-order-board__prompt {
  margin: 0;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.rank-order-board__scale {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rank-order-board__endpoint {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  align-self: center;
  margin: 0;
  padding: 4px 12px 4px 6px;
  border-radius: var(--radius-pill);
  background: var(--g-surface);
  border: 1px solid var(--g-line);
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.3;
  max-width: 100%;
  overflow-wrap: anywhere;
  @include hyphenate-long-words;
}

.rank-order-board__endpoint-dot {
  display: grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 5px;
  border-radius: var(--radius-pill);
  background: var(--g-accent);
  color: var(--g-on-accent);
  font-family: var(--font-display);
  font-size: var(--text-xs);
  font-weight: 700;
}

.rank-order-board__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rank-order-board__card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 60px;
  padding: 8px;
  border: 2px solid var(--g-line);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  cursor: grab;
  user-select: none;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;

  &--dragging {
    z-index: var(--z-drag-chip);
    border-color: var(--g-accent);
    box-shadow: 0 10px 24px rgb(var(--rgb-night) / 0.18);
    cursor: grabbing;
    transition: none;
  }

  &--correct {
    border-color: var(--color-green-dark);
    background: rgb(var(--rgb-green) / 0.14);
  }

  &--wrong {
    border-color: var(--g-bad);
    background: var(--g-bad-soft);
  }

  @include tablet {
    gap: 12px;
    min-height: 56px;
    padding: 10px 12px;
  }
}

.rank-order-board__handle {
  display: grid;
  flex: none;
  place-items: center;
  align-self: stretch;
  // Отступы карточки тоже берут её: палец попадает по точкам с первого раза
  width: 44px;
  min-height: 44px;
  margin: -8px;
  color: var(--g-muted);
  touch-action: none;

  svg {
    width: 18px;
    height: 18px;
    fill: currentcolor;
  }
}

.rank-order-board__thumb {
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-s);
  object-fit: cover;
  background: rgb(var(--rgb-white) / 0.5);
}

.rank-order-board__text {
  flex: 1;
  min-width: 0;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
  @include hyphenate-long-words(12, 3);
}

.rank-order-board__badge {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  color: var(--color-white);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1;

  &--correct {
    background: var(--color-green-dark);
  }

  &--wrong {
    background: var(--g-bad);
    color: var(--g-on-bad);
  }
}

.rank-order-board__arrows {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 4px;

  @include tablet {
    flex-direction: row;
    gap: 6px;
  }
}

.rank-order-board__arrow {
  display: grid;
  place-items: center;
  width: 40px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--g-line);
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }
}

.rank-order-board__summary {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
}

.rank-order-board__error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.16);
  text-align: center;

  p {
    margin: 0;
    font-size: var(--text-s);
    font-weight: 600;
  }
}

.rank-order-board__restart {
  @include play-secondary;
}

.rank-order-board__actions {
  display: flex;
  justify-content: center;
  margin-top: 2px;
  transition: opacity 0.3s ease;

  &--waiting {
    visibility: hidden;
    opacity: 0;
  }
}

.rank-order-board__check {
  @include play-action;
  width: 100%;

  @include tablet {
    width: auto;
    min-width: 220px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rank-order-board__card {
    transition: none;
  }
}
</style>
