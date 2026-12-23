<template>
  <div class="letter-gap-picker" :class="{ 'letter-gap-picker--multiline': multiline }">
    <div class="letter-gap-picker__head">
      <span class="letter-gap-picker__label">{{ label }}</span>
      <button
        v-if="gaps.length > 0"
        class="letter-gap-picker__clear"
        type="button"
        :disabled="disabled"
        @click="clearGaps"
      >
        {{ t('teacher.missingLettersEditor.clearGaps') }}
      </button>
    </div>

    <div class="letter-gap-picker__canvas" role="group" :aria-label="label">
      <template v-for="(line, lineIndex) in lines" :key="lineIndex">
        <div class="letter-gap-picker__line">
          <template v-for="(token, tokenIndex) in line" :key="`${lineIndex}-${tokenIndex}`">
            <span v-if="token.kind === 'word'" class="letter-gap-picker__word">
              <button
                v-for="letter in token.letters"
                :key="letter.index"
                type="button"
                class="letter-gap-picker__tile"
                :class="tileClasses(letter.index)"
                :aria-pressed="hiddenSet.has(letter.index)"
                :aria-label="
                  hiddenSet.has(letter.index)
                    ? t('teacher.missingLettersEditor.tileHiddenAria', { letter: letter.char })
                    : t('teacher.missingLettersEditor.tileVisibleAria', { letter: letter.char })
                "
                :disabled="disabled"
                @click="toggleIndex(letter.index, token.letters)"
              >
                {{ letter.char }}
              </button>
            </span>
            <span v-else class="letter-gap-picker__sep">{{ token.text }}</span>
          </template>
        </div>
      </template>
    </div>

    <p v-if="!multiline && gaps.length > 0" class="letter-gap-picker__preview">
      <span class="letter-gap-picker__preview-label">{{ t('teacher.missingLettersEditor.studentPreview') }}</span>
      <span class="letter-gap-picker__preview-word">
        <template v-for="(segment, segIdx) in previewSegments" :key="segIdx">
          <template v-if="segment">{{ segment }}</template>
          <span v-if="segIdx < previewSegments.length - 1" class="letter-gap-picker__preview-blank" aria-hidden="true" />
        </template>
      </span>
    </p>

    <p v-if="notice" class="letter-gap-picker__notice" role="status">{{ notice }}</p>
  </div>
</template>

<script setup lang="ts">
import {
  expandGapsToLetterIndices,
  isLetterChar,
  mergeLetterIndicesToGaps,
  splitByGaps,
  toCodePoints,
} from '@nataskium/shared/missing-letters'
import {
  MAX_MISSING_LETTERS_GAP_LENGTH,
  type MissingLettersGap,
} from '@nataskium/shared/schemas'
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'

type LetterCell = { index: number; char: string }
type Token = { kind: 'word'; letters: LetterCell[] } | { kind: 'sep'; text: string }

const props = withDefaults(
  defineProps<{
    text: string
    gaps: readonly MissingLettersGap[]
    maxGaps: number
    maxTotalAllowed?: number
    label: string
    disabled?: boolean
    multiline?: boolean
  }>(),
  { disabled: false, multiline: false, maxTotalAllowed: undefined },
)

const emit = defineEmits<{
  'update:gaps': [gaps: MissingLettersGap[]]
}>()

const { t } = useI18n()
const notice = ref('')

watch(
  () => props.text,
  () => {
    notice.value = ''
  },
)

const hiddenSet = computed(() => new Set(expandGapsToLetterIndices(props.gaps)))
const previewSegments = computed(() => splitByGaps(props.text, props.gaps))

const lines = computed<Token[][]>(() => {
  const chars = toCodePoints(props.text)
  const result: Token[][] = [[]]
  let cursor = 0

  while (cursor < chars.length) {
    const ch = chars[cursor]!
    if (ch === '\n') {
      result.push([])
      cursor++
      continue
    }

    const currentLine = result[result.length - 1]!
    if (isLetterChar(ch)) {
      const letters: LetterCell[] = []
      while (cursor < chars.length && isLetterChar(chars[cursor]!)) {
        letters.push({ index: cursor, char: chars[cursor]! })
        cursor++
      }
      currentLine.push({ kind: 'word', letters })
    } else {
      let sep = ''
      while (cursor < chars.length && chars[cursor] !== '\n' && !isLetterChar(chars[cursor]!)) {
        sep += chars[cursor]!
        cursor++
      }
      currentLine.push({ kind: 'sep', text: sep })
    }
  }

  return result
})

function tileClasses(index: number): Record<string, boolean> {
  const isHidden = hiddenSet.value.has(index)
  if (!isHidden) return {}
  return {
    'letter-gap-picker__tile--hidden': true,
    'letter-gap-picker__tile--join-left': hiddenSet.value.has(index - 1),
    'letter-gap-picker__tile--join-right': hiddenSet.value.has(index + 1),
  }
}

function toggleIndex(index: number, wordLetters: readonly LetterCell[]): void {
  notice.value = ''
  const nextSet = new Set(hiddenSet.value)
  const isAdding = !nextSet.has(index)

  if (isAdding) {
    nextSet.add(index)
    const allWordHidden = wordLetters.every((cell) => nextSet.has(cell.index))
    if (allWordHidden) {
      notice.value = t('teacher.missingLettersEditor.pickerNotice.needVisibleLetter')
      return
    }
  } else {
    nextSet.delete(index)
  }

  const merged = mergeLetterIndicesToGaps(nextSet)
  if (merged.some((gap) => gap.end - gap.start > MAX_MISSING_LETTERS_GAP_LENGTH)) {
    notice.value = t('teacher.missingLettersEditor.pickerNotice.maxGapLength', {
      max: MAX_MISSING_LETTERS_GAP_LENGTH,
    })
    return
  }

  if (merged.length > props.maxGaps) {
    notice.value = t('teacher.missingLettersEditor.pickerNotice.maxGaps', { max: props.maxGaps })
    return
  }

  if (props.maxTotalAllowed !== undefined && merged.length > props.maxTotalAllowed) {
    notice.value = t('teacher.missingLettersEditor.pickerNotice.maxTotalGaps')
    return
  }

  const byKey = new Map<string, string[]>()
  for (const gap of props.gaps) {
    byKey.set(`${gap.start}:${gap.end}`, [...gap.distractors])
  }

  const nextGaps: MissingLettersGap[] = merged.map((span) => ({
    start: span.start,
    end: span.end,
    distractors: byKey.get(`${span.start}:${span.end}`) ?? [],
  }))

  emit('update:gaps', nextGaps)
}

function clearGaps(): void {
  notice.value = ''
  emit('update:gaps', [])
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.letter-gap-picker {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid rgb(var(--rgb-blue) / 0.2);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.04);
}

.letter-gap-picker__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.letter-gap-picker__label {
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 700;
}

.letter-gap-picker__clear {
  min-height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-s);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.letter-gap-picker__canvas {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.letter-gap-picker__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 2px;
  line-height: 1.6;
}

.letter-gap-picker__word {
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 3px;
}

.letter-gap-picker__sep {
  white-space: pre-wrap;
  color: var(--color-text);
  font-size: var(--text-l);
  font-weight: 600;
  padding-inline: 2px;
}

.letter-gap-picker__tile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 44px;
  padding: 0 6px;
  border: 2px solid rgb(var(--rgb-blue) / 0.26);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;

  @include desktop {
    min-width: 44px;
    height: 48px;
    font-size: var(--text-xl);
  }

  @media (hover: hover) {
    &:hover:not(:disabled) {
      border-color: var(--color-blue);
      background: rgb(var(--rgb-blue) / 0.1);
    }
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.letter-gap-picker__tile--hidden {
  border-color: var(--color-orange-dark);
  border-style: dashed;
  background: rgb(var(--rgb-orange) / 0.2);
  color: var(--color-orange-dark);

  @media (hover: hover) {
    &:hover:not(:disabled) {
      border-color: var(--color-orange-dark);
      background: rgb(var(--rgb-orange) / 0.3);
    }
  }
}

.letter-gap-picker__tile--join-left {
  margin-left: -5px;
  border-left-width: 0;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.letter-gap-picker__tile--join-right {
  border-right-width: 0;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

// Связный текст выглядит как обычный читаемый текст без рамок вокруг каждой буквы:
// при наведении буква мягко подсвечивается, а по клику превращается в яркий пропуск
.letter-gap-picker--multiline {
  background: var(--color-white);
  padding: 16px;

  .letter-gap-picker__canvas {
    gap: 10px;
  }

  .letter-gap-picker__line {
    display: block;
    font-size: var(--text-l);
    line-height: 2;

    @include desktop {
      font-size: var(--text-2xl);
      line-height: 2.05;
    }
  }

  .letter-gap-picker__word {
    display: inline;
    white-space: nowrap;
  }

  .letter-gap-picker__sep {
    padding-inline: 0;
    font-size: inherit;
    font-weight: 500;
  }

  .letter-gap-picker__tile {
    display: inline;
    min-width: 0;
    height: auto;
    margin: 0;
    padding: 2px 1px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text);
    font-family: inherit;
    font-size: inherit;
    font-weight: 500;
    line-height: inherit;

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: rgb(var(--rgb-blue) / 0.16);
        color: var(--color-blue-dark);
      }
    }
  }

  .letter-gap-picker__tile--hidden {
    padding: 1px 5px;
    margin-inline: 1px;
    border: 1.5px dashed var(--color-orange-dark);
    border-radius: 7px;
    background: rgb(var(--rgb-orange) / 0.22);
    color: var(--color-orange-dark);
    font-weight: 700;

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: rgb(var(--rgb-orange) / 0.34);
        color: var(--color-orange-dark);
      }
    }
  }

  .letter-gap-picker__tile--join-left {
    margin-left: -2px;
    padding-left: 1px;
    border-left-width: 0;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  .letter-gap-picker__tile--join-right {
    margin-right: 0;
    padding-right: 1px;
    border-right-width: 0;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }
}

.letter-gap-picker__preview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding-top: 8px;
  border-top: 1px solid rgb(var(--rgb-blue) / 0.14);
  font-size: var(--text-s);
}

.letter-gap-picker__preview-label {
  color: var(--color-text-muted);
  font-weight: 500;
}

.letter-gap-picker__preview-word {
  display: inline-flex;
  align-items: center;
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 700;
  color: var(--color-text);
}

.letter-gap-picker__preview-blank {
  display: inline-block;
  width: 18px;
  height: 18px;
  margin-inline: 2px;
  border: 1.5px dashed var(--color-blue);
  border-radius: 5px;
  background: rgb(var(--rgb-blue) / 0.1);
}

.letter-gap-picker__notice {
  margin: 0;
  color: var(--color-orange-dark);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.35;
}

@media (prefers-reduced-motion: reduce) {
  .letter-gap-picker__tile {
    transition: none;
  }
}
</style>
