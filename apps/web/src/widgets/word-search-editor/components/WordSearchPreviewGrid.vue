<template>
  <section class="ws-preview" :aria-label="t('teacher.wordSearchEditor.previewTitle')">
    <div class="ws-preview__head">
      <h2 class="ws-preview__title">{{ t('teacher.wordSearchEditor.previewTitle') }}</h2>
      <button
        v-if="layout !== null"
        class="ws-preview__rebuild"
        type="button"
        :disabled="disabled"
        @click="$emit('rebuild')"
      >
        {{ t('teacher.wordSearchEditor.rebuildGrid') }}
      </button>
    </div>

    <div
      v-if="layout !== null"
      class="ws-preview__grid"
      :style="{ '--ws-cols': layout.width }"
      role="img"
      :aria-label="t('teacher.wordSearchEditor.previewAria', { width: layout.width, height: layout.height, count: layout.words.length })"
    >
      <div
        v-for="(cell, idx) in cells"
        :key="idx"
        class="ws-preview__cell"
        :class="cell.wordIndex !== null ? `ws-preview__cell--word ws-preview__cell--c${cell.wordIndex % PALETTE_SIZE}` : ''"
      >
        {{ cell.letter }}
      </div>
    </div>

    <p v-else-if="unplacedIndexes.length > 0" class="ws-preview__warn" role="alert">
      {{ t('teacher.wordSearchEditor.unplacedNotice') }}
    </p>

    <p v-else class="ws-preview__empty">
      {{ t('teacher.wordSearchEditor.previewEmpty') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import type { WordSearchContent } from '@nataskium/shared/schemas'
import { splitWordSearchCells, wordSearchStepOf } from '@nataskium/shared/word-search'
import { computed } from 'vue'
import { useI18n } from '#imports'

const PALETTE_SIZE = 6

type PreviewCell = {
  letter: string
  wordIndex: number | null
}

const props = defineProps<{
  layout: WordSearchContent | null
  unplacedIndexes: readonly number[]
  disabled?: boolean
}>()

defineEmits<{
  rebuild: []
}>()

const { t } = useI18n()

const cells = computed<PreviewCell[]>(() => {
  if (props.layout === null) return []
  const { width, height, grid, words } = props.layout
  const wordByCell = new Map<number, number>()

  words.forEach((placed, wordIndex) => {
    const len = splitWordSearchCells(placed.word).length
    const [dr, dc] = wordSearchStepOf(placed.direction)
    for (let i = 0; i < len; i++) {
      const r = placed.row + dr * i
      const c = placed.col + dc * i
      wordByCell.set(r * width + c, wordIndex)
    }
  })

  const flat: PreviewCell[] = []
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const idx = r * width + c
      flat.push({
        letter: grid[r]?.[c] ?? '',
        wordIndex: wordByCell.get(idx) ?? null,
      })
    }
  }
  return flat
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.ws-preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px solid rgb(var(--rgb-green) / 0.35);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-green) / 0.05);

  @include tablet {
    gap: 14px;
    padding: 18px;
  }
}

.ws-preview__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ws-preview__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 700;
}

.ws-preview__rebuild {
  min-height: 40px;
  padding: 6px 14px;
  border: 2px solid var(--color-blue);
  border-radius: var(--radius-pill);
  background: var(--color-white);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
}

.ws-preview__grid {
  display: grid;
  grid-template-columns: repeat(var(--ws-cols), minmax(0, 1fr));
  gap: 2px;
  width: 100%;
  max-width: 340px;
  margin: 0 auto;

  @include tablet {
    gap: 3px;
    max-width: 440px;
  }
}

.ws-preview__cell {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: 1px solid rgb(var(--rgb-night) / 0.1);
  border-radius: 5px;
  background: var(--color-white);
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  line-height: 1;

  @include tablet {
    border-radius: 6px;
    font-size: var(--text-s);
  }
}

.ws-preview__cell--word {
  color: var(--color-night);
  border-color: transparent;
}

.ws-preview__cell--c0 {
  background: rgb(var(--rgb-blue) / 0.2);
}

.ws-preview__cell--c1 {
  background: rgb(var(--rgb-green) / 0.25);
}

.ws-preview__cell--c2 {
  background: rgb(var(--rgb-orange) / 0.25);
}

.ws-preview__cell--c3 {
  background: rgb(168 85 247 / 0.22);
}

.ws-preview__cell--c4 {
  background: rgb(20 184 166 / 0.24);
}

.ws-preview__cell--c5 {
  background: rgb(236 72 153 / 0.2);
}

.ws-preview__empty {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.ws-preview__warn {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.4;

  &::before {
    content: '!';
    flex: none;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-size: var(--text-xs);
    font-weight: 700;
  }
}
</style>
