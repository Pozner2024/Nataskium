import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fillBlanksPlayApi, type PlayFillBlanksFinishResponse } from '@/entities/fill-blanks'
import { usePlaySession } from '@/features/play-core'
import type { FillBlanksReview, PlaceOutcome } from './types'

type FillBlanksPhase = 'play' | 'result'

// Слова в банке перемешивает сервер, сегменты текста идут в порядке учителя
export const useFillBlanksPlayStore = defineStore('fill-blanks-play', () => {
  const segments = ref<string[]>([])
  const words = ref<string[]>([])
  // placements[i] — индекс слова в words, поставленного в пропуск i; null — пусто
  const placements = ref<(number | null)[]>([])
  // Слово, выбранное тапом или клавиатурой (запасной путь)
  const picked = ref<number | null>(null)
  const phase = ref<FillBlanksPhase>('play')
  const review = ref<FillBlanksReview | null>(null)

  const session = usePlaySession({
    type: 'fillblanks',
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      segments.value = []
      words.value = []
      placements.value = []
      picked.value = null
      phase.value = 'play'
      review.value = null
    },
    apply: (response) => {
      segments.value = response.segments
      words.value = response.words
      placements.value = response.words.map(() => null)
      return response
    },
    // Расстановка после проверки остаётся: из неё итог берёт «Ваш ответ»
    finish: (source, version) =>
      fillBlanksPlayApi.finish(source, {
        version,
        answers: placements.value.map((word) => (word === null ? null : (words.value[word] ?? null))),
      }),
    showResult: (response: PlayFillBlanksFinishResponse) => {
      review.value = response.review ?? null
      phase.value = 'result'
    },
    onExpire: () => {
      picked.value = null
    },
  })

  const pool = computed(() => words.value.map((_, index) => index).filter((index) => !placements.value.includes(index)))
  const blankCount = computed(() => words.value.length)
  const placedCount = computed(() => placements.value.filter((word) => word !== null).length)
  const isComplete = computed(() => words.value.length > 0 && pool.value.length === 0)
  const isLocked = computed(() => !session.isIdle.value)
  const canCheck = computed(() => isComplete.value && !isLocked.value)

  function blankOf(wordIndex: number): number | null {
    const index = placements.value.indexOf(wordIndex)
    return index === -1 ? null : index
  }

  function pickWord(wordIndex: number): void {
    if (isLocked.value || words.value[wordIndex] === undefined) return
    picked.value = picked.value === wordIndex ? null : wordIndex
  }

  function clearPick(): void {
    picked.value = null
  }

  // Одно слово — максимум в одном пропуске: иначе сервер отклонит ответ. В занятом пропуске
  // старое слово возвращается в банк, обмена местами нет
  function placeWord(wordIndex: number, blankIndex: number): PlaceOutcome | null {
    if (isLocked.value || words.value[wordIndex] === undefined || blankIndex < 0 || blankIndex >= words.value.length) {
      return null
    }
    picked.value = null
    const from = blankOf(wordIndex)
    if (from === blankIndex) return null
    const replaced = placements.value[blankIndex] ?? null
    const next = [...placements.value]
    if (from !== null) next[from] = null
    next[blankIndex] = wordIndex
    placements.value = next
    return { replaced }
  }

  function moveBlankWord(fromBlank: number, toBlank: number): PlaceOutcome | null {
    const word = placements.value[fromBlank] ?? null
    if (word === null) return null
    return placeWord(word, toBlank)
  }

  function returnBlankWord(blankIndex: number): number | null {
    if (isLocked.value) return null
    const word = placements.value[blankIndex] ?? null
    if (word === null) return null
    placements.value = placements.value.map((value, index) => (index === blankIndex ? null : value))
    if (picked.value === word) picked.value = null
    return word
  }

  async function check(): Promise<void> {
    if (canCheck.value) await session.finish()
  }

  return {
    ...session.store,
    segments, words, placements, picked, phase, review,
    pool, blankCount, placedCount, isComplete, isLocked, canCheck,
    blankOf, pickWord, clearPick, placeWord, moveBlankWord, returnBlankWord, load: session.start, check,
  }
})
