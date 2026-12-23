<template>
  <section class="crossword-preview" :aria-label="t('teacher.crosswordEditor.previewTitle')">
    <div class="crossword-preview__head">
      <h2 class="crossword-preview__title">{{ t('teacher.crosswordEditor.previewTitle') }}</h2>
      <button
        v-if="layout !== null"
        class="crossword-preview__rebuild"
        type="button"
        :disabled="disabled"
        @click="$emit('rebuild')"
      >
        {{ t('teacher.crosswordEditor.rebuildGrid') }}
      </button>
    </div>

    <div v-if="layout !== null" class="crossword-preview__scroll">
      <div
        class="crossword-preview__grid"
        :style="{ '--cw-cols': layout.width }"
        role="img"
        :aria-label="t('teacher.crosswordEditor.previewAria', { width: layout.width, height: layout.height, count: layout.words.length })"
      >
        <div
          v-for="(cell, idx) in cells"
          :key="idx"
          class="crossword-preview__cell"
          :class="{ 'crossword-preview__cell--filled': cell !== null }"
        >
          <span v-if="cell?.number" class="crossword-preview__num">{{ cell.number }}</span>
          <span v-if="cell" class="crossword-preview__letter">{{ cell.letter }}</span>
        </div>
      </div>
    </div>

    <p v-else-if="unplacedIndexes.length > 0" class="crossword-preview__warn" role="alert">
      {{ t('teacher.crosswordEditor.unconnectedNotice', { words: unplacedNumbers }) }}
    </p>

    <p v-else class="crossword-preview__empty">
      {{ t('teacher.crosswordEditor.previewEmpty') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { assignCrosswordNumbers, splitCrosswordCells } from '@nataskium/shared/crossword'
import type { CrosswordContent } from '@nataskium/shared/schemas'
import { computed } from 'vue'
import { useI18n } from '#imports'

type PreviewCell = { letter: string; number?: number } | null

const props = defineProps<{
  layout: CrosswordContent | null
  unplacedIndexes: readonly number[]
  disabled?: boolean
}>()

defineEmits<{
  rebuild: []
}>()

const { t } = useI18n()

const unplacedNumbers = computed(() => props.unplacedIndexes.map((idx) => idx + 1).join(', '))

const cells = computed<PreviewCell[]>(() => {
  if (props.layout === null) return []
  const { width, height, words } = props.layout
  const flat: PreviewCell[] = Array.from({ length: width * height }, () => null)
  const numbered = assignCrosswordNumbers(words)

  for (const word of numbered) {
    const letters = splitCrosswordCells(word.word)
    const dr = word.direction === 'down' ? 1 : 0
    const dc = word.direction === 'across' ? 1 : 0
    for (let i = 0; i < letters.length; i++) {
      const r = word.row + dr * i
      const c = word.col + dc * i
      const pos = r * width + c
      const existing = flat[pos]
      flat[pos] = {
        letter: letters[i]!,
        number: i === 0 ? word.number : existing?.number,
      }
    }
  }
  return flat
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.crossword-preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px solid rgb(var(--rgb-blue) / 0.25);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.04);
}

.crossword-preview__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.crossword-preview__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 700;
}

.crossword-preview__rebuild {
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

.crossword-preview__scroll {
  overflow-x: auto;
  padding-bottom: 4px;
}

.crossword-preview__grid {
  display: grid;
  grid-template-columns: repeat(var(--cw-cols), 28px);
  gap: 2px;
  width: fit-content;
  margin: 0 auto;

  @include tablet {
    grid-template-columns: repeat(var(--cw-cols), 34px);
    gap: 3px;
  }
}

.crossword-preview__cell {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 5px;

  @include tablet {
    width: 34px;
    height: 34px;
    border-radius: 6px;
  }
}

.crossword-preview__cell--filled {
  border: 1.5px solid var(--color-blue);
  background: var(--color-white);
}

.crossword-preview__num {
  position: absolute;
  top: 1px;
  left: 2px;
  color: var(--color-blue-dark);
  font-size: 8px;
  font-weight: 700;
  line-height: 1;
}

.crossword-preview__letter {
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1;
}

.crossword-preview__empty {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.crossword-preview__warn {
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
