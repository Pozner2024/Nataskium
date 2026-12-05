import { splitCrosswordCells } from '@nataskium/shared/crossword'
import type { QuizResult } from '@nataskium/shared/grading'
import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  crosswordPlayApi,
  type PlayCrosswordFinishResponse,
  type PlayCrosswordResponse,
  type PlayCrosswordWord,
} from '@/entities/crossword'
import { playApi } from '@/entities/quiz'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'

export type CrosswordPlayStatus = 'loading' | 'ready' | 'notFound' | 'failed'
export type CrosswordPlayPhase = 'playing' | 'result'
export type CrosswordCheckOutcome = 'correct' | 'wrong' | null

const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const MS_PER_SECOND = 1000
const WRONG_CLEAR_DELAY_MS = 480
const SOLVED_ANIM_DELAY_MS = 680

export const cellKey = (row: number, col: number): string => `${row},${col}`

export function wordCellsOf(word: PlayCrosswordWord): Array<{ row: number; col: number; key: string }> {
  const dr = word.direction === 'down' ? 1 : 0
  const dc = word.direction === 'across' ? 1 : 0
  return Array.from({ length: word.length }, (_, i) => {
    const row = word.row + dr * i
    const col = word.col + dc * i
    return { row, col, key: cellKey(row, col) }
  })
}

export const useCrosswordPlayStore = defineStore('crossword-play', () => {
  const source = ref<PlaySource | null>(null)
  const status = ref<CrosswordPlayStatus>('loading')
  const phase = ref<CrosswordPlayPhase>('playing')
  const title = ref('')
  const showAnswers = ref(true)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const width = ref(0)
  const height = ref(0)
  const words = ref<PlayCrosswordWord[]>([])

  const cells = ref<Record<string, string>>({})
  const lockedCells = ref<Record<string, boolean>>({})
  const solvedWords = ref<Record<number, boolean>>({})
  const firstWrongAnswers = ref<Record<number, string>>({})

  const activeWordIndex = ref<number | null>(null)
  const cursorOffset = ref(0)
  const justSolvedWordIndex = ref<number | null>(null)
  const wrongWordIndex = ref<number | null>(null)
  const isChecking = ref(false)
  const isFinishing = ref(false)
  const isCompleting = ref(false)
  const actionError = ref<'conflict' | 'failed' | null>(null)

  const result = ref<QuizResult | null>(null)
  const review = ref<PlayCrosswordFinishResponse['review']>(undefined)
  const startedAt = ref<number | null>(null)
  const elapsedSeconds = ref<number | null>(null)
  const timedOut = ref(false)

  let paused = false
  let pausedElapsedMs: number | null = null
  let pendingTimeout: ReturnType<typeof setTimeout> | null = null
  let epoch = 0

  const totalWords = computed(() => words.value.length)
  const solvedCount = computed(() => Object.keys(solvedWords.value).length)
  const activeWord = computed(() =>
    activeWordIndex.value === null ? null : (words.value[activeWordIndex.value] ?? null),
  )

  function clearPendingTimeout(): void {
    if (pendingTimeout !== null) {
      clearTimeout(pendingTimeout)
      pendingTimeout = null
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

  function reset(): void {
    epoch++
    clearPendingTimeout()
    source.value = null
    phase.value = 'playing'
    title.value = ''
    showAnswers.value = true
    version.value = ''
    timer.value = { mode: 'none' }
    width.value = 0
    height.value = 0
    words.value = []
    cells.value = {}
    lockedCells.value = {}
    solvedWords.value = {}
    firstWrongAnswers.value = {}
    activeWordIndex.value = null
    cursorOffset.value = 0
    justSolvedWordIndex.value = null
    wrongWordIndex.value = null
    isChecking.value = false
    isFinishing.value = false
    actionError.value = null
    result.value = null
    review.value = undefined
    startedAt.value = null
    elapsedSeconds.value = null
    timedOut.value = false
    paused = false
    pausedElapsedMs = null
    isCompleting.value = false
  }

  function firstEditableOffset(wordIndex: number): number {
    const word = words.value[wordIndex]
    if (!word) return 0
    const list = wordCellsOf(word)
    const emptyIdx = list.findIndex((c) => !lockedCells.value[c.key] && !(cells.value[c.key] ?? ''))
    if (emptyIdx !== -1) return emptyIdx
    const unlockedIdx = list.findIndex((c) => !lockedCells.value[c.key])
    return unlockedIdx !== -1 ? unlockedIdx : 0
  }

  function applyLoaded(response: PlayCrosswordResponse): void {
    clearPendingTimeout()
    title.value = response.title
    showAnswers.value = response.showAnswers
    version.value = response.version
    timer.value = response.timer
    width.value = response.width
    height.value = response.height
    words.value = response.words
    cells.value = {}
    lockedCells.value = {}
    solvedWords.value = {}
    firstWrongAnswers.value = {}
    activeWordIndex.value = null
    cursorOffset.value = 0
    justSolvedWordIndex.value = null
    wrongWordIndex.value = null
    isChecking.value = false
    isFinishing.value = false
    actionError.value = null
    result.value = null
    review.value = undefined
    timedOut.value = false
    phase.value = 'playing'
    elapsedSeconds.value = null
    paused = false
    pausedElapsedMs = null
    isCompleting.value = false
    startedAt.value = Date.now()
    status.value = 'ready'
  }

  async function load(nextSource?: PlaySource, initial?: PlayCrosswordResponse): Promise<void> {
    clearPendingTimeout()
    if (nextSource !== undefined) source.value = nextSource
    const currentSource = source.value
    if (initial !== undefined) {
      applyLoaded(initial)
      return
    }
    if (!isPlaySourceValid(currentSource)) {
      status.value = 'notFound'
      return
    }
    status.value = 'loading'
    const startedEpoch = ++epoch
    try {
      const response = await playApi.get(currentSource)
      if (startedEpoch !== epoch) return
      if (response.type !== 'crossword') {
        status.value = 'notFound'
        return
      }
      applyLoaded(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      status.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'failed'
    }
  }

  function wordsAtCell(row: number, col: number): number[] {
    const found: number[] = []
    words.value.forEach((word, index) => {
      const dr = word.direction === 'down' ? 1 : 0
      const dc = word.direction === 'across' ? 1 : 0
      for (let i = 0; i < word.length; i++) {
        if (word.row + dr * i === row && word.col + dc * i === col) {
          found.push(index)
          break
        }
      }
    })
    return found
  }

  function offsetInWord(wordIndex: number, row: number, col: number): number {
    const word = words.value[wordIndex]
    if (!word) return 0
    return word.direction === 'across' ? col - word.col : row - word.row
  }

  function selectWord(wordIndex: number): void {
    if (wordIndex < 0 || wordIndex >= words.value.length) return
    activeWordIndex.value = wordIndex
    cursorOffset.value = firstEditableOffset(wordIndex)
  }

  function flushPendingWrongClear(): void {
    if (wrongWordIndex.value === null) return
    clearPendingTimeout()
    const wrongWord = words.value[wrongWordIndex.value]
    if (wrongWord) {
      const nextCells = { ...cells.value }
      for (const c of wordCellsOf(wrongWord)) {
        if (!lockedCells.value[c.key]) {
          nextCells[c.key] = ''
        }
      }
      cells.value = nextCells
    }
    wrongWordIndex.value = null
  }

  function selectCell(row: number, col: number): void {
    flushPendingWrongClear()
    const candidates = wordsAtCell(row, col)
    if (candidates.length === 0) return

    // Повторный клик на пересечение переключает направление
    if (candidates.length > 1 && activeWordIndex.value !== null && candidates.includes(activeWordIndex.value)) {
      const currentIdx = activeWordIndex.value
      const active = words.value[currentIdx]
      const activeOff = offsetInWord(currentIdx, row, col)
      const isSameCell = activeOff === cursorOffset.value
      if (isSameCell || solvedWords.value[currentIdx]) {
        const other = candidates.find((idx) => idx !== currentIdx) ?? currentIdx
        activeWordIndex.value = other
        cursorOffset.value = offsetInWord(other, row, col)
        return
      }
      if (active) {
        cursorOffset.value = activeOff
        return
      }
    }

    const preferred = candidates.find((idx) => !solvedWords.value[idx]) ?? candidates[0]!
    activeWordIndex.value = preferred
    cursorOffset.value = offsetInWord(preferred, row, col)
  }

  function stepWord(delta: 1 | -1): void {
    if (words.value.length === 0) return
    const base = activeWordIndex.value ?? (delta === 1 ? -1 : 0)
    const next = (base + delta + words.value.length) % words.value.length
    selectWord(next)
  }

  function wordValue(wordIndex: number): string | null {
    const word = words.value[wordIndex]
    if (!word) return null
    const list = wordCellsOf(word)
    const chars: string[] = []
    for (const c of list) {
      const ch = cells.value[c.key] ?? ''
      if (ch === '') return null
      chars.push(ch)
    }
    return chars.join('')
  }

  function isWordComplete(wordIndex: number): boolean {
    return wordValue(wordIndex) !== null
  }

  async function checkWord(wordIndex: number): Promise<CrosswordCheckOutcome> {
    if (phase.value !== 'playing' || isChecking.value || isFinishing.value || isCompleting.value) return null
    if (solvedWords.value[wordIndex]) return null
    const currentSource = source.value
    const answer = wordValue(wordIndex)
    if (currentSource === null || answer === null) return null

    isChecking.value = true
    actionError.value = null
    const startedEpoch = epoch
    try {
      const response = await crosswordPlayApi.check(currentSource, {
        version: version.value,
        wordIndex,
        answer,
      })
      if (startedEpoch !== epoch || phase.value !== 'playing' || timedOut.value) {
        isChecking.value = false
        return null
      }
      isChecking.value = false

      const word = words.value[wordIndex]
      if (!word) return null

      if (response.correct) {
        const nextSolved: Record<number, boolean> = { ...solvedWords.value, [wordIndex]: true }
        const nextLocked = { ...lockedCells.value }
        for (const c of wordCellsOf(word)) {
          nextLocked[c.key] = true
        }
        // Слова, все клетки которых уже заблокированы верными пересечениями, засчитываются автоматически
        words.value.forEach((otherWord, idx) => {
          if (nextSolved[idx]) return
          if (wordCellsOf(otherWord).every((c) => nextLocked[c.key])) {
            nextSolved[idx] = true
          }
        })
        lockedCells.value = nextLocked
        solvedWords.value = nextSolved
        justSolvedWordIndex.value = wordIndex

        const allSolved = Object.keys(nextSolved).length >= words.value.length
        if (allSolved) {
          isCompleting.value = true
          freezeClock()
          clearPendingTimeout()
          pendingTimeout = setTimeout(() => {
            pendingTimeout = null
            justSolvedWordIndex.value = null
            void finish()
          }, SOLVED_ANIM_DELAY_MS)
        } else {
          clearPendingTimeout()
          pendingTimeout = setTimeout(() => {
            pendingTimeout = null
            justSolvedWordIndex.value = null
            if (activeWordIndex.value === wordIndex) {
              activeWordIndex.value = null
            }
          }, SOLVED_ANIM_DELAY_MS)
        }
        return 'correct'
      }

      // Неверное слово: запоминаем первую ошибку для честной оценки и стираем незафиксированные буквы после короткой тряски
      if (firstWrongAnswers.value[wordIndex] === undefined) {
        firstWrongAnswers.value = { ...firstWrongAnswers.value, [wordIndex]: answer }
      }
      wrongWordIndex.value = wordIndex
      clearPendingTimeout()
      pendingTimeout = setTimeout(() => {
        pendingTimeout = null
        const nextCells = { ...cells.value }
        for (const c of wordCellsOf(word)) {
          if (!lockedCells.value[c.key]) {
            nextCells[c.key] = ''
          }
        }
        cells.value = nextCells
        wrongWordIndex.value = null
        if (activeWordIndex.value === wordIndex) {
          cursorOffset.value = firstEditableOffset(wordIndex)
        }
      }, WRONG_CLEAR_DELAY_MS)
      return 'wrong'
    } catch (error) {
      if (startedEpoch !== epoch || phase.value !== 'playing' || timedOut.value) {
        isChecking.value = false
        return null
      }
      isChecking.value = false
      actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'conflict' : 'failed'
      return null
    }
  }

  async function typeText(raw: string): Promise<CrosswordCheckOutcome> {
    if (phase.value !== 'playing' || isChecking.value || isFinishing.value || isCompleting.value) return null
    flushPendingWrongClear()
    const wordIdx = activeWordIndex.value
    const word = activeWord.value
    if (wordIdx === null || !word || solvedWords.value[wordIdx]) return null

    const letters = splitCrosswordCells(raw).filter((ch) => /^\p{L}$/u.test(ch))
    if (letters.length === 0) return null

    const list = wordCellsOf(word)
    const nextCells = { ...cells.value }
    let offset = cursorOffset.value

    for (const letter of letters) {
      while (offset < list.length && lockedCells.value[list[offset]!.key]) {
        offset++
      }
      if (offset >= list.length) break
      nextCells[list[offset]!.key] = letter
      offset++
    }

    cells.value = nextCells
    while (offset < list.length && lockedCells.value[list[offset]!.key]) {
      offset++
    }
    cursorOffset.value = Math.min(offset, list.length - 1)

    if (isWordComplete(wordIdx)) {
      return checkWord(wordIdx)
    }
    return null
  }

  function backspace(): void {
    if (phase.value !== 'playing' || isChecking.value || isFinishing.value || isCompleting.value) return
    flushPendingWrongClear()
    const wordIdx = activeWordIndex.value
    const word = activeWord.value
    if (wordIdx === null || !word || solvedWords.value[wordIdx]) return

    const list = wordCellsOf(word)
    const current = list[cursorOffset.value]
    if (current && !lockedCells.value[current.key] && (cells.value[current.key] ?? '') !== '') {
      const nextCells = { ...cells.value }
      nextCells[current.key] = ''
      cells.value = nextCells
      return
    }

    for (let i = cursorOffset.value - 1; i >= 0; i--) {
      const target = list[i]!
      if (lockedCells.value[target.key]) continue
      cursorOffset.value = i
      if ((cells.value[target.key] ?? '') !== '') {
        const nextCells = { ...cells.value }
        nextCells[target.key] = ''
        cells.value = nextCells
      }
      return
    }
  }

  async function finish(): Promise<void> {
    if (phase.value === 'result' || isFinishing.value) return
    const currentSource = source.value
    if (currentSource === null) return

    flushPendingWrongClear()
    clearPendingTimeout()
    justSolvedWordIndex.value = null
    isFinishing.value = true
    actionError.value = null

    const prevStartedAt = startedAt.value
    const prevElapsed = elapsedSeconds.value
    if (!timedOut.value) freezeClock()

    // Для честной оценки: если слово было проверено с ошибкой на 1-й попытке, отправляем тот первый неверный ответ
    const answers = words.value.map((_, index) => {
      if (firstWrongAnswers.value[index] !== undefined) return firstWrongAnswers.value[index]!
      return wordValue(index)
    })

    const startedEpoch = epoch
    try {
      const response = await crosswordPlayApi.finish(currentSource, {
        version: version.value,
        answers,
      })
      if (startedEpoch !== epoch) return
      result.value = response.result
      review.value = response.review
      isFinishing.value = false
      isCompleting.value = false
      phase.value = 'result'
    } catch (error) {
      if (startedEpoch !== epoch) return
      isFinishing.value = false
      isCompleting.value = false
      if (!timedOut.value) {
        startedAt.value = prevStartedAt
        elapsedSeconds.value = prevElapsed
      }
      actionError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'conflict' : 'failed'
    }
  }

  function restart(): void {
    clearPendingTimeout()
    cells.value = {}
    lockedCells.value = {}
    solvedWords.value = {}
    firstWrongAnswers.value = {}
    activeWordIndex.value = null
    cursorOffset.value = 0
    justSolvedWordIndex.value = null
    wrongWordIndex.value = null
    isChecking.value = false
    isFinishing.value = false
    actionError.value = null
    result.value = null
    review.value = undefined
    timedOut.value = false
    phase.value = 'playing'
    elapsedSeconds.value = null
    paused = false
    pausedElapsedMs = null
    isCompleting.value = false
    startedAt.value = Date.now()
  }

  function expire(): void {
    if (phase.value === 'result' || isCompleting.value || isFinishing.value) return
    clearPendingTimeout()
    isChecking.value = false
    timedOut.value = true
    if (timer.value.mode === 'limit') {
      elapsedSeconds.value = timer.value.seconds
      startedAt.value = null
      paused = false
      pausedElapsedMs = null
    } else {
      freezeClock()
    }
    void finish()
  }

  function pauseClock(): void {
    if (paused || phase.value === 'result' || isCompleting.value) return
    paused = true
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    elapsedSeconds.value = Math.max(0, Math.floor(pausedElapsedMs / MS_PER_SECOND))
    startedAt.value = null
  }

  function resumeClock(): void {
    if (!paused) return
    paused = false
    if (pausedElapsedMs === null) return
    if (phase.value !== 'result' && !isCompleting.value) {
      startedAt.value = Date.now() - pausedElapsedMs
      elapsedSeconds.value = null
    }
    pausedElapsedMs = null
  }

  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  return {
    status,
    phase,
    title,
    showAnswers,
    timer,
    width,
    height,
    words,
    cells,
    lockedCells,
    solvedWords,
    activeWordIndex,
    cursorOffset,
    justSolvedWordIndex,
    wrongWordIndex,
    isChecking,
    isFinishing,
    isCompleting,
    actionError,
    result,
    review,
    startedAt,
    elapsedSeconds,
    timedOut,
    totalWords,
    solvedCount,
    activeWord,
    load,
    selectWord,
    selectCell,
    stepWord,
    isWordComplete,
    typeText,
    backspace,
    checkWord,
    finish,
    restart,
    expire,
    pauseClock,
    resumeClock,
    dispose,
  }
})
