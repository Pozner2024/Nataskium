import type { QuizResult } from '@nataskium/shared/grading'
import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  type PlayWordSearchFinishResponse,
  type PlayWordSearchResponse,
  type PlayWordSearchSegment,
  wordSearchPlayApi,
} from '@/entities/word-search'
import { usePlayClock, usePlayLoader, type PlayLoadStatus } from '@/features/play-core'
import { ApiError } from '@/shared'

export type WordSearchPlayStatus = PlayLoadStatus
export type WordSearchPlayPhase = 'playing' | 'result'
export type WordSearchCheckOutcome = 'correct' | 'wrong' | 'duplicate' | null

export type FoundWordEntry = {
  wordIndex: number
  word: string
  segment: PlayWordSearchSegment
  cells: string[]
  colorIndex: number
}

const CONFLICT_STATUS = 409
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
  const timedOut = ref(false)

  let wrongTimeout: ReturnType<typeof setTimeout> | null = null
  let completeTimeout: ReturnType<typeof setTimeout> | null = null
  let unconfirmedSegment: PlayWordSearchSegment | null = null

  const clock = usePlayClock(() => phase.value === 'result' || isCompleting.value)
  const loader = usePlayLoader({
    type: 'wordsearch',
    apply,
    onReset: () => {
      unconfirmedSegment = null
      clearTimeouts()
      clock.reset()
    },
  })
  const { source, status } = loader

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

  function clearBoard(): void {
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
    timedOut.value = false
  }

  function apply(response: PlayWordSearchResponse): void {
    clearBoard()
    title.value = response.title
    showAnswers.value = response.showAnswers
    version.value = response.version
    timer.value = response.timer
    width.value = response.width
    height.value = response.height
    allowDiagonals.value = response.allowDiagonals
    grid.value = response.grid.map((row) => [...row])
    wordCount.value = response.wordCount
    clock.start()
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
    const isCurrent = loader.track()

    try {
      const response = await wordSearchPlayApi.check(currentSource, {
        version: version.value,
        ...segment,
      })
      if (!isCurrent() || phase.value !== 'playing') return null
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
        clock.stop()
        completeTimeout = setTimeout(() => {
          completeTimeout = null
          void finish()
        }, SOLVED_ANIM_DELAY_MS)
      }
      return 'correct'
    } catch (error) {
      if (!isCurrent() || phase.value !== 'playing' || isFinishing.value) return null
      actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'conflict' : 'failed'
      return null
    } finally {
      if (isCurrent()) isChecking.value = false
    }
  }

  async function finish(): Promise<void> {
    const currentSource = source.value
    if (status.value !== 'ready' || phase.value === 'result' || isFinishing.value || currentSource === null) return
    clearTimeouts()
    isFinishing.value = true
    actionError.value = null
    const isCurrent = loader.track()

    const found = foundWords.value.map((entry) => entry.segment)
    if (unconfirmedSegment !== null) found.push(unconfirmedSegment)
    // Часы идут до успешного ответа: после сбоя отправки лимит времени должен действовать дальше
    const submittedElapsed = clock.elapsedNow() ?? clock.elapsedSeconds.value

    try {
      const response = await wordSearchPlayApi.finish(currentSource, {
        version: version.value,
        found,
      })
      if (!isCurrent()) return
      unconfirmedSegment = null
      clock.stop()
      clock.elapsedSeconds.value = submittedElapsed
      result.value = response.result
      review.value = response.review
      phase.value = 'result'
    } catch (error) {
      if (!isCurrent()) return
      isCompleting.value = false
      actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'conflict' : 'failed'
    } finally {
      if (isCurrent()) isFinishing.value = false
    }
  }

  function expire(): void {
    if (status.value !== 'ready' || phase.value !== 'playing' || isCompleting.value || isFinishing.value || timedOut.value) return
    timedOut.value = true
    if (timer.value.mode === 'limit') clock.stopAt(timer.value.seconds)
    else clock.stop()
    void finish()
  }

  async function restart(): Promise<void> {
    if (actionError.value === 'conflict') {
      await loader.load()
      return
    }
    loader.invalidate()
    clearBoard()
    clock.start()
  }

  function dispose(): void {
    loader.dispose()
    clearBoard()
    clock.reset()
    title.value = ''
    showAnswers.value = true
    version.value = ''
    timer.value = { mode: 'none' }
    width.value = 0
    height.value = 0
    allowDiagonals.value = false
    grid.value = []
    wordCount.value = 0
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
    startedAt: clock.startedAt,
    elapsedSeconds: clock.elapsedSeconds,
    timedOut,
    load: loader.load,
    checkSelection,
    finish,
    expire,
    restart,
    pauseClock: clock.pauseClock,
    holdClock: clock.holdClock,
    restartClock: clock.restartClock,
    resumeClock: clock.resumeClock,
    dispose,
  }
})
