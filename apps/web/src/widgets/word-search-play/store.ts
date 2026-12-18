import type { QuizResult } from '@nataskium/shared/grading'
import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { playApi } from '@/entities/quiz'
import {
  type PlayWordSearchFinishResponse,
  type PlayWordSearchResponse,
  type PlayWordSearchSegment,
  wordSearchPlayApi,
} from '@/entities/word-search'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'

export type WordSearchPlayStatus = 'loading' | 'ready' | 'notFound' | 'failed'
export type WordSearchPlayPhase = 'playing' | 'result'
export type WordSearchCheckOutcome = 'correct' | 'wrong' | 'duplicate' | null

export type FoundWordEntry = {
  wordIndex: number
  word: string
  segment: PlayWordSearchSegment
  cells: string[]
  colorIndex: number
}

const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const MS_PER_SECOND = 1000
const WRONG_CLEAR_DELAY_MS = 420
const SOLVED_ANIM_DELAY_MS = 650
const PALETTE_SIZE = 6

export const wsCellKey = (row: number, col: number): string => `${row},${col}`

export function segmentCellKeys(segment: PlayWordSearchSegment): string[] {
  const dr = Math.sign(segment.endRow - segment.startRow)
  const dc = Math.sign(segment.endCol - segment.startCol)
  const steps = Math.max(Math.abs(segment.endRow - segment.startRow), Math.abs(segment.endCol - segment.startCol))
  const keys: string[] = []
  for (let i = 0; i <= steps; i++) {
    keys.push(wsCellKey(segment.startRow + dr * i, segment.startCol + dc * i))
  }
  return keys
}

function sameSegment(a: PlayWordSearchSegment, b: PlayWordSearchSegment): boolean {
  const forward =
    a.startRow === b.startRow && a.startCol === b.startCol && a.endRow === b.endRow && a.endCol === b.endCol
  const backward =
    a.startRow === b.endRow && a.startCol === b.endCol && a.endRow === b.startRow && a.endCol === b.startCol
  return forward || backward
}

export const useWordSearchPlayStore = defineStore('word-search-play', () => {
  const source = ref<PlaySource | null>(null)
  const status = ref<WordSearchPlayStatus>('loading')
  const phase = ref<WordSearchPlayPhase>('playing')
  const title = ref('')
  const showAnswers = ref(true)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const width = ref(0)
  const height = ref(0)
  const allowDiagonals = ref(false)
  const grid = ref<string[][]>([])
  const wordCount = ref(0)

  const foundWords = ref<FoundWordEntry[]>([])
  const wrongCells = ref<string[]>([])
  const justFoundCells = ref<string[]>([])
  const isChecking = ref(false)
  const isFinishing = ref(false)
  const isCompleting = ref(false)
  const actionError = ref<'conflict' | 'failed' | null>(null)

  const result = ref<QuizResult | null>(null)
  const review = ref<PlayWordSearchFinishResponse['review']>(undefined)
  const startedAt = ref<number | null>(null)
  const elapsedSeconds = ref<number | null>(null)
  const timedOut = ref(false)

  let paused = false
  let pausedElapsedMs: number | null = null
  let wrongTimeout: ReturnType<typeof setTimeout> | null = null
  let completeTimeout: ReturnType<typeof setTimeout> | null = null
  let epoch = 0
  let unconfirmedSegment: PlayWordSearchSegment | null = null

  const foundCount = computed(() => foundWords.value.length)

  const foundCellColorMap = computed<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    for (const entry of foundWords.value) {
      for (const key of entry.cells) {
        map[key] = entry.colorIndex
      }
    }
    return map
  })

  function clearTimeouts(): void {
    if (wrongTimeout !== null) {
      clearTimeout(wrongTimeout)
      wrongTimeout = null
    }
    if (completeTimeout !== null) {
      clearTimeout(completeTimeout)
      completeTimeout = null
    }
  }

  function freezeClock(): void {
    if (startedAt.value !== null) {
      elapsedSeconds.value = Math.max(0, Math.floor((Date.now() - startedAt.value) / MS_PER_SECOND))
      startedAt.value = null
    } else if (pausedElapsedMs !== null) {
      elapsedSeconds.value = Math.max(0, Math.floor(pausedElapsedMs / MS_PER_SECOND))
    }
    paused = false
    pausedElapsedMs = null
  }

  function pauseClock(): void {
    if (paused || phase.value !== 'playing' || startedAt.value === null) return
    pausedElapsedMs = Math.max(0, Date.now() - startedAt.value)
    startedAt.value = null
    paused = true
  }

  function resumeClock(): void {
    if (!paused || phase.value !== 'playing') return
    startedAt.value = Date.now() - (pausedElapsedMs ?? 0)
    pausedElapsedMs = null
    paused = false
  }

  function resetPlayState(): void {
    epoch++
    unconfirmedSegment = null
    clearTimeouts()
    phase.value = 'playing'
    foundWords.value = []
    wrongCells.value = []
    justFoundCells.value = []
    isChecking.value = false
    isFinishing.value = false
    isCompleting.value = false
    actionError.value = null
    result.value = null
    review.value = undefined
    elapsedSeconds.value = null
    timedOut.value = false
    paused = false
    pausedElapsedMs = null
    startedAt.value = Date.now()
  }

  function applyInitial(response: PlayWordSearchResponse): void {
    title.value = response.title
    showAnswers.value = response.showAnswers
    version.value = response.version
    timer.value = response.timer
    width.value = response.width
    height.value = response.height
    allowDiagonals.value = response.allowDiagonals
    grid.value = response.grid.map((row) => [...row])
    wordCount.value = response.wordCount
    status.value = 'ready'
    resetPlayState()
  }

  async function load(nextSource?: PlaySource, initial?: PlayWordSearchResponse): Promise<void> {
    const startedEpoch = ++epoch
    unconfirmedSegment = null
    if (nextSource !== undefined) source.value = nextSource
    const currentSource = source.value
    if (!isPlaySourceValid(currentSource)) {
      status.value = 'notFound'
      return
    }
    if (initial !== undefined) {
      applyInitial(initial)
      return
    }

    status.value = 'loading'
    try {
      const response = await playApi.get(currentSource)
      if (startedEpoch !== epoch) return
      if (response.type !== 'wordsearch') {
        status.value = 'notFound'
        return
      }
      applyInitial(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      status.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'failed'
    }
  }

  async function checkSelection(segment: PlayWordSearchSegment): Promise<WordSearchCheckOutcome> {
    if (status.value !== 'ready' || phase.value !== 'playing' || isChecking.value || isFinishing.value || isCompleting.value || timedOut.value) {
      return null
    }
    if (source.value === null) return null

    if (foundWords.value.some((entry) => sameSegment(entry.segment, segment))) {
      return 'duplicate'
    }

    const currentSource = source.value
    unconfirmedSegment = segment
    isChecking.value = true
    actionError.value = null
    const startedEpoch = epoch

    try {
      const response = await wordSearchPlayApi.check(currentSource, {
        version: version.value,
        ...segment,
      })
      if (startedEpoch !== epoch || phase.value !== 'playing') return null
      unconfirmedSegment = null

      if (!response.matched || response.wordIndex === undefined || response.word === undefined) {
        wrongCells.value = segmentCellKeys(segment)
        if (wrongTimeout !== null) clearTimeout(wrongTimeout)
        wrongTimeout = setTimeout(() => {
          wrongCells.value = []
          wrongTimeout = null
        }, WRONG_CLEAR_DELAY_MS)
        return 'wrong'
      }

      if (foundWords.value.some((entry) => entry.wordIndex === response.wordIndex)) {
        return 'duplicate'
      }

      const cells = segmentCellKeys(segment)
      const colorIndex = foundWords.value.length % PALETTE_SIZE
      foundWords.value = [
        ...foundWords.value,
        {
          wordIndex: response.wordIndex,
          word: response.word,
          segment,
          cells,
          colorIndex,
        },
      ]
      justFoundCells.value = cells

      if (!isFinishing.value && foundWords.value.length >= wordCount.value) {
        isCompleting.value = true
        freezeClock()
        completeTimeout = setTimeout(() => {
          completeTimeout = null
          void finish()
        }, SOLVED_ANIM_DELAY_MS)
      }
      return 'correct'
    } catch (error) {
      if (startedEpoch !== epoch || phase.value !== 'playing' || isFinishing.value) return null
      actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'conflict' : 'failed'
      return null
    } finally {
      if (startedEpoch === epoch) isChecking.value = false
    }
  }

  async function finish(): Promise<void> {
    const currentSource = source.value
    if (status.value !== 'ready' || phase.value === 'result' || isFinishing.value || currentSource === null) return
    clearTimeouts()
    isFinishing.value = true
    actionError.value = null
    const startedEpoch = epoch

    const found = foundWords.value.map((entry) => entry.segment)
    if (unconfirmedSegment !== null) found.push(unconfirmedSegment)

    try {
      const response = await wordSearchPlayApi.finish(currentSource, {
        version: version.value,
        found,
      })
      if (startedEpoch !== epoch) return
      unconfirmedSegment = null
      if (elapsedSeconds.value === null) freezeClock()
      result.value = response.result
      review.value = response.review
      phase.value = 'result'
    } catch (error) {
      if (startedEpoch !== epoch) return
      isCompleting.value = false
      actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'conflict' : 'failed'
    } finally {
      if (startedEpoch === epoch) isFinishing.value = false
    }
  }

  function expire(): void {
    if (phase.value !== 'playing' || timedOut.value) return
    timedOut.value = true
    if (timer.value.mode === 'limit') {
      elapsedSeconds.value = timer.value.seconds
      startedAt.value = null
      paused = false
      pausedElapsedMs = null
    } else if (elapsedSeconds.value === null) {
      freezeClock()
    }
    void finish()
  }

  async function restart(): Promise<void> {
    if (actionError.value === 'conflict') {
      await load()
      return
    }
    resetPlayState()
  }

  function dispose(): void {
    epoch++
    unconfirmedSegment = null
    clearTimeouts()
    source.value = null
    status.value = 'loading'
    phase.value = 'playing'
    foundWords.value = []
    wrongCells.value = []
    justFoundCells.value = []
    result.value = null
    review.value = undefined
    startedAt.value = null
    elapsedSeconds.value = null
    timedOut.value = false
    paused = false
    pausedElapsedMs = null
  }

  return {
    source,
    status,
    phase,
    title,
    showAnswers,
    version,
    timer,
    width,
    height,
    allowDiagonals,
    grid,
    wordCount,
    foundWords,
    foundCount,
    foundCellColorMap,
    wrongCells,
    justFoundCells,
    isChecking,
    isFinishing,
    isCompleting,
    actionError,
    result,
    review,
    startedAt,
    elapsedSeconds,
    timedOut,
    load,
    checkSelection,
    finish,
    expire,
    restart,
    pauseClock,
    resumeClock,
    dispose,
  }
})
