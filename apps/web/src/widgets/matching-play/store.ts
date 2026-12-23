import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { matchingPlayApi, type PlayMatchingFinishResponse } from '@/entities/matching'
import { usePlaySession } from '@/features/play-core'
import type { PlaceOutcome } from './types'

type MatchingPhase = 'play' | 'result'
type Review = NonNullable<PlayMatchingFinishResponse['review']>

// Слова перемешивает сервер, определения идут в порядке учителя: номер определения — его индекс
export const useMatchingPlayStore = defineStore('matching-play', () => {
  const definitions = ref<string[]>([])
  const terms = ref<string[]>([])
  // placements[i] — индекс слова в terms, поставленного к определению i; null — пусто
  const placements = ref<(number | null)[]>([])
  // Слово, выбранное тапом или клавиатурой (запасной путь)
  const picked = ref<number | null>(null)
  const phase = ref<MatchingPhase>('play')
  const review = ref<Review | null>(null)

  const session = usePlaySession({
    type: 'matching',
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      definitions.value = []
      terms.value = []
      placements.value = []
      picked.value = null
      phase.value = 'play'
      review.value = null
    },
    apply: ({ matching }) => {
      definitions.value = matching.definitions
      terms.value = matching.terms
      placements.value = matching.definitions.map(() => null)
      return matching
    },
    // Расстановка после проверки остаётся: из неё итог берёт «Ваш ответ»
    finish: (source, version) =>
      matchingPlayApi.finish(source, {
        version,
        answers: placements.value.map((term) => (term === null ? null : (terms.value[term] ?? null))),
      }),
    showResult: (response: PlayMatchingFinishResponse) => {
      review.value = response.review ?? null
      phase.value = 'result'
    },
    onExpire: () => {
      picked.value = null
    },
  })

  const pool = computed(() => terms.value.map((_, index) => index).filter((index) => !placements.value.includes(index)))
  const placedCount = computed(() => placements.value.filter((term) => term !== null).length)
  const isComplete = computed(() => terms.value.length > 0 && pool.value.length === 0)
  const isLocked = computed(() => !session.isIdle.value)
  const canCheck = computed(() => isComplete.value && !isLocked.value)

  function definitionOf(term: number): number | null {
    const index = placements.value.indexOf(term)
    return index === -1 ? null : index
  }

  function pick(term: number): void {
    if (isLocked.value || terms.value[term] === undefined) return
    picked.value = picked.value === term ? null : term
  }

  function cancelPick(): void {
    picked.value = null
  }

  // Одно слово — максимум у одного определения: иначе сервер отклонит ответ. На занятом определении
  // старое слово возвращается к словам, обмена местами нет
  function place(term: number, definition: number): PlaceOutcome | null {
    if (isLocked.value || terms.value[term] === undefined || definitions.value[definition] === undefined) return null
    picked.value = null
    const from = definitionOf(term)
    if (from === definition) return null
    const replaced = placements.value[definition] ?? null
    const next = [...placements.value]
    if (from !== null) next[from] = null
    next[definition] = term
    placements.value = next
    return { replaced }
  }

  function unplace(definition: number): number | null {
    if (isLocked.value) return null
    const term = placements.value[definition] ?? null
    if (term === null) return null
    placements.value = placements.value.map((value, index) => (index === definition ? null : value))
    if (picked.value === term) picked.value = null
    return term
  }

  async function check(): Promise<void> {
    if (canCheck.value) await session.finish()
  }

  return {
    ...session.store,
    definitions, terms, placements, picked, phase, review,
    pool, placedCount, isComplete, isLocked, canCheck,
    definitionOf, pick, cancelPick, place, unplace, start: session.start, check,
  }
})
