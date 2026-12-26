<template>
  <div class="group-sort-board">
    <div class="group-sort-board__center">
      <EntranceCard
        items=".group-sort-board__tray, .group-sort-board__group"
        @entering="store.holdClock()"
        @landed="onLanded"
      >
        <div class="group-sort-board__workspace">
      <div
        ref="tray"
        class="group-sort-board__tray"
        :class="{
          'group-sort-board__tray--over': isReturning,
          'group-sort-board__tray--empty': store.pool.length === 0,
        }"
      >
        <div class="group-sort-board__tray-head">
          <p v-if="isReturning" id="group-sort-tray-title" class="group-sort-board__tray-title group-sort-board__tray-title--return">
            {{ t('groupSortPlay.returnHere') }}
          </p>
          <p v-else-if="store.isComplete" class="group-sort-board__done">
            <span class="group-sort-board__done-mark" aria-hidden="true">✓</span>
            <span>{{ t('groupSortPlay.allSorted') }}</span>
          </p>
          <template v-else>
            <p id="group-sort-tray-title" ref="trayTitle" class="group-sort-board__tray-title" tabindex="-1">
              {{ t('groupSortPlay.trayTitle') }}
            </p>
            <p class="group-sort-board__tray-count">
              {{ t('groupSortPlay.remainingHint', { left: store.pool.length }) }}
            </p>
          </template>
          <PlayTimer :mode="store.timer.mode" />
        </div>

        <button
          v-if="pickedInGroup !== null"
          class="group-sort-board__return-btn"
          type="button"
          @click="returnPicked"
        >
          {{ t('groupSortPlay.returnCard', { card: itemText(store.picked) }) }}
        </button>

        <ul v-if="store.pool.length > 0" class="group-sort-board__pool" aria-labelledby="group-sort-tray-title">
          <li v-for="itemIndex in store.pool" :key="itemIndex" class="group-sort-board__pool-item">
            <button
              class="group-sort-board__chip"
              :class="{
                'group-sort-board__chip--picked': store.picked === itemIndex,
                'group-sort-board__chip--ghost': drag.dragged.value?.item === itemIndex,
              }"
              type="button"
              :disabled="store.isLocked"
              :aria-pressed="store.picked === itemIndex"
              @pointerdown="drag.startPress($event, { item: itemIndex, fromGroup: null })"
              @click="tapItem(itemIndex)"
            >
              {{ store.items[itemIndex] }}
            </button>
          </li>
        </ul>
      </div>

      <div
        class="group-sort-board__groups"
        :style="{ '--group-count': store.groups.length }"
      >
        <section
          v-for="(groupName, groupIndex) in store.groups"
          :key="groupIndex"
          :ref="(el) => setGroupEl(groupIndex, el)"
          class="group-sort-board__group"
          :class="{
            'group-sort-board__group--over': isOverGroup(groupIndex),
            'group-sort-board__group--armed': store.picked !== null || drag.dragged.value !== null,
          }"
          :role="store.picked !== null ? 'button' : undefined"
          :tabindex="store.picked !== null ? 0 : undefined"
          @click="tapGroup(groupIndex)"
          @keydown.enter.prevent="tapGroup(groupIndex)"
          @keydown.space.prevent="tapGroup(groupIndex)"
        >
          <header class="group-sort-board__group-head">
            <h2 class="group-sort-board__group-name">{{ groupName }}</h2>
            <span class="group-sort-board__group-count">{{ store.itemsInGroup(groupIndex).length }}</span>
          </header>

          <ul v-if="store.itemsInGroup(groupIndex).length > 0" class="group-sort-board__group-items">
            <li
              v-for="itemIndex in store.itemsInGroup(groupIndex)"
              :key="itemIndex"
              class="group-sort-board__group-item"
            >
              <button
                class="group-sort-board__chip group-sort-board__chip--placed"
                :class="{
                  'group-sort-board__chip--picked': store.picked === itemIndex,
                  'group-sort-board__chip--ghost': drag.dragged.value?.item === itemIndex,
                }"
                type="button"
                :disabled="store.isLocked"
                :aria-pressed="store.picked === itemIndex"
                @pointerdown.stop="drag.startPress($event, { item: itemIndex, fromGroup: groupIndex })"
                @click.stop="tapPlacedItem(itemIndex, groupIndex)"
              >
                {{ store.items[itemIndex] }}
              </button>
            </li>
          </ul>
          <p v-else class="group-sort-board__group-empty">
            {{ t('groupSortPlay.dropHere') }}
          </p>
        </section>
      </div>
      </div>
      </EntranceCard>
    </div>

    <div class="group-sort-board__footer" :class="{ 'group-sort-board__footer--waiting': !landed }">
      <button
        class="group-sort-board__check"
        type="button"
        :disabled="!store.canCheck"
        @click="store.check()"
      >
        {{ store.busy ? t('groupSortPlay.checking') : t('groupSortPlay.check') }}
      </button>
    </div>

    <div
      v-if="drag.dragged.value"
      class="group-sort-board__lifted"
      :style="liftedStyle"
      aria-hidden="true"
    >
      {{ itemText(drag.dragged.value.item) }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, useTemplateRef, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import { EntranceCard, PLAYER_SCROLL_KEY, PlayTimer, usePlayerSound } from '@/features/play-session'
import { focusInPlace, isDialogOpen } from '@/shared'
import { useGroupSortPlayStore } from '../store'
import { useGroupSortDrag, type DragSource, type DropTarget } from '../useGroupSortDrag'

const { t } = useI18n()
const landed = ref(false)
const trayTitle = useTemplateRef<HTMLElement>('trayTitle')

function onLanded(played: boolean): void {
  landed.value = true
  if (played) store.restartClock()
  focusInPlace(trayTitle.value)
}
const store = useGroupSortPlayStore()
const playSound = usePlayerSound()
const tray = useTemplateRef<HTMLElement>('tray')
const scrollContainer = inject(PLAYER_SCROLL_KEY, null)
const groupEls = ref<(HTMLElement | null)[]>([])

const drag = useGroupSortDrag({
  tray,
  scrollContainer,
  groups: () => store.groups.map((_, index) => groupEls.value[index] ?? null),
  isLocked: computed(() => store.isLocked),
  onLift: () => {
    store.clearPick()
  },
  onDrop: dropItem,
})

const isReturning = computed(
  () => drag.dragged.value?.fromGroup !== null && drag.dragged.value?.fromGroup !== undefined && drag.over.value?.kind === 'tray',
)

const pickedInGroup = computed(() => {
  if (store.picked === null) return null
  return store.assignments[store.picked] ?? null
})

const liftedStyle = computed(() => {
  const card = drag.dragged.value
  if (!card) return {}
  return {
    transform: `translate3d(${drag.pointer.value.x - card.offset.x}px, ${drag.pointer.value.y - card.offset.y}px, 0)`,
    width: card.width > 0 ? `${card.width}px` : undefined,
  }
})

function setGroupEl(index: number, el: Element | ComponentPublicInstance | null): void {
  groupEls.value[index] = el instanceof HTMLElement ? el : null
}

function isOverGroup(groupIndex: number): boolean {
  const target = drag.over.value
  return target?.kind === 'group' && target.index === groupIndex
}

function itemText(itemIndex: number | null): string {
  return itemIndex === null ? '' : (store.items[itemIndex] ?? '')
}

function tapItem(itemIndex: number): void {
  if (drag.consumeClick()) return
  store.pickItem(itemIndex)
}

function tapGroup(groupIndex: number): void {
  if (store.picked === null) return
  if (store.placeItem(store.picked, groupIndex)) playSound('select')
}

function tapPlacedItem(itemIndex: number, groupIndex: number): void {
  if (drag.consumeClick()) return
  if (store.picked !== null && store.picked !== itemIndex) {
    if (store.placeItem(store.picked, groupIndex)) playSound('select')
    return
  }
  store.pickItem(itemIndex)
}

function returnPicked(): void {
  if (store.picked === null) return
  store.returnItem(store.picked)
}

function dropItem(source: DragSource, target: DropTarget | null): void {
  if (target?.kind === 'group') {
    if (store.placeItem(source.item, target.index)) playSound('select')
    return
  }
  if (target?.kind === 'tray' && source.fromGroup !== null) {
    store.returnItem(source.item)
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && store.picked !== null && drag.dragged.value === null && !isDialogOpen()) {
    store.clearPick()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

.group-sort-board {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  padding-top: 8px;

  @include tablet {
    gap: 18px;
    padding-top: 0;
  }

  @include desktop {
    gap: 20px;
  }
}

.group-sort-board__center {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  width: 100%;
}

.group-sort-board__workspace {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  padding-top: 14px;

  @include tablet {
    gap: 18px;
    padding-top: 16px;
  }

  @include desktop {
    gap: 24px;
  }
}

.group-sort-board__tray {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px solid var(--g-divider);
  border-radius: var(--radius-l);
  background: var(--g-surface);
  transition: border-color 0.15s ease, background-color 0.15s ease;

  @include tablet {
    padding: 16px 20px;
  }

  @include desktop {
    gap: 16px;
    padding: 24px 28px;
  }
}

.group-sort-board__tray--over {
  border-color: var(--g-accent);
}

.group-sort-board__tray--empty {
  border-color: var(--g-ok);
  background: var(--g-ok-soft);
}

.group-sort-board__tray-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.group-sort-board__tray-title,
.group-sort-board__done {
  margin: 0;
  color: var(--g-text);
  font-size: var(--text-m);
  font-weight: 700;

  @include desktop {
    font-size: var(--text-2xl);
  }
}

.group-sort-board__done {
  display: flex;
  align-items: center;
  gap: 8px;
}

.group-sort-board__done-mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--g-ok);
  color: var(--g-on-ok);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1;
}

.group-sort-board__tray-title--return {
  color: var(--g-accent);
}

.group-sort-board__tray-count {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);
  font-weight: 600;

  @include desktop {
    font-size: var(--text-l);
  }
}

.group-sort-board__return-btn {
  align-self: flex-start;
  min-height: 44px;
  padding: 6px 12px;
  border: 1px solid var(--g-divider);
  border-radius: var(--radius-s);
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
}

.group-sort-board__pool {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include desktop {
    gap: 12px;
  }
}

.group-sort-board__pool-item,
.group-sort-board__group-item {
  display: flex;
}

.group-sort-board__chip {
  min-height: 40px;
  padding: 8px 14px;
  border: 2px solid var(--g-divider);
  border-radius: var(--radius-m);
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  line-height: 1.25;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    opacity 0.15s ease;

  &:active:not(:disabled) {
    cursor: grabbing;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @include desktop {
    min-height: 56px;
    padding: 12px 22px;
    font-size: var(--text-2xl);
  }
}

.group-sort-board__chip--placed {
  background: var(--g-surface);
}

.group-sort-board__chip--picked {
  border-color: var(--g-accent);
  box-shadow: 0 0 0 2px var(--g-accent);
}

.group-sort-board__chip--ghost {
  opacity: 0.25;
}

.group-sort-board__groups {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: stretch;
  }

  @include desktop {
    grid-template-columns: repeat(var(--group-count, 2), minmax(0, 1fr));
    gap: 22px;
  }
}

.group-sort-board__group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 92px;
  padding: 14px;
  border: 2px dashed var(--g-divider);
  border-radius: var(--radius-l);
  background: var(--g-surface);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;

  @include tablet {
    min-height: 200px;
    padding: 18px;
  }

  @include desktop {
    gap: 16px;
    min-height: 340px;
    padding: 28px;
  }
}

.group-sort-board__group--armed {
  cursor: pointer;

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.group-sort-board__group--over {
  border-style: solid;
  border-color: var(--g-accent);
  box-shadow: inset 0 0 0 2px var(--g-accent);
}

.group-sort-board__group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.group-sort-board__group-name {
  margin: 0;
  color: var(--g-text);
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;

  @include tablet {
    font-size: var(--text-l);
  }

  @include desktop {
    font-size: var(--text-2xl);
  }
}

.group-sort-board__group-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-width: 26px;
  height: 26px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: var(--g-divider);
  color: var(--g-text);
  font-size: var(--text-s);
  font-weight: 700;

  @include desktop {
    min-width: 34px;
    height: 34px;
    font-size: var(--text-l);
  }
}

.group-sort-board__group-items {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  @include desktop {
    gap: 12px;
  }
}

.group-sort-board__group-empty {
  margin: 0;
  color: var(--g-muted);
  font-size: var(--text-s);

  @include desktop {
    font-size: var(--text-l);
  }
}

.group-sort-board__footer {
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

.group-sort-board__check {
  @include play-action;

  width: 100%;
  min-height: 54px;
  font-size: var(--text-l);

  @include tablet {
    width: auto;
    min-width: 240px;
    padding-inline: 32px;
  }

  @include desktop {
    min-height: 60px;
    min-width: 280px;
    font-size: var(--text-xl);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.group-sort-board__lifted {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-drag-chip);
  pointer-events: none;
  padding: 8px 14px;
  border: 2px solid var(--g-accent);
  border-radius: var(--radius-m);
  background: var(--g-hand);
  color: var(--color-white);
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
  box-shadow: 0 12px 28px rgb(0 0 0 / 0.25);
  overflow-wrap: anywhere;

  @include desktop {
    padding: 12px 22px;
    font-size: var(--text-2xl);
  }
}
</style>
