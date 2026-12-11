import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { anagramPlayApi, type PlayAnagramItem, type PlayAnagramResponse } from '@/entities/anagram'
import { playApi, type QuizResult } from '@/entities/quiz'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import type { AnagramReview, AnagramStatus, StepFeedback } from './types'

type AnagramPhase = 'play' | 'result'

const MS_PER_SECOND = 1000
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

export const useAnagramPlayStore = defineStore('anagram-play', () => {
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const items = ref<PlayAnagramItem[]>([])
  const questionOrder = ref<number[]>([])
  const currentIndex = ref(0)
  // slots[slotIndex] — индекс буквы в текущем items[currentIndex].letters; null — пустой слот
  const slots = ref<(number | null)[]>([])
  // Собранные ответы по каждому слову (для отправки в finish)
  const answers = ref<(string | null)[]>([])
  const feedback = ref<StepFeedback | null>(null)
  const phase = ref<AnagramPhase>('play')
  const status = ref<AnagramStatus>('loading')
  const busy = ref(false)
  const result = ref<QuizResult | null>(null)
  const review = ref<AnagramReview | null>(null)
  const startedAt = ref<number | null>(null)
  const timedOut = ref(false)
  const elapsedSeconds = ref<number | null>(null)
  const clockHeld = ref(false)

  let retryAction: (() => Promise<void>) | null = null
  let epoch = 0
  let finishing = false
  let paused = false
  let pausedElapsedMs: number | null = null

  const totalCount = computed(() => items.value.length)
  const currentItem = computed<PlayAnagramItem | null>(() => items.value[currentIndex.value] ?? null)
  const currentLetters = computed(() => currentItem.value?.letters ?? [])
  const pool = computed(() =>
    currentLetters.value.map((_, index) => index).filter((index) => !slots.value.includes(index)),
  )
  const isWordComplete = computed(() => slots.value.length > 0 && slots.value.every((idx) => idx !== null))
  const isStepChecked = computed(() => feedback.value !== null)
  const isLastWord = computed(() => currentIndex.value >= totalCount.value - 1)
  const isLocked = computed(() => phase.value !== 'play' || busy.value || timedOut.value || status.value !== 'ready')
  const isBoardLocked = computed(() => isLocked.value || isStepChecked.value)
  const canSubmitStep = computed(() => isWordComplete.value && !isBoardLocked.value)

  function currentAssembledWord(): string {
    return slots.value.map((letterIndex) => (letterIndex === null ? '' : (currentLetters.value[letterIndex] ?? ''))).join('')
  }

  function initSlotsFor(index: number): void {
    const item = items.value[index]
    slots.value = item ? item.letters.map(() => null) : []
    feedback.value = null
  }

  function placeLetterInFirstEmpty(letterIndex: number): boolean {
    if (isBoardLocked.value || currentLetters.value[letterIndex] === undefined) return false
    if (slots.value.includes(letterIndex)) return false
    const emptyIndex = slots.value.indexOf(null)
    if (emptyIndex === -1) return false
    const next = [...slots.value]
    next[emptyIndex] = letterIndex
    slots.value = next
    return true
  }

  function placeLetterAt(letterIndex: number, slotIndex: number): boolean {
    if (isBoardLocked.value || currentLetters.value[letterIndex] === undefined) return false
    if (slotIndex < 0 || slotIndex >= slots.value.length) return false
    const fromSlot = slots.value.indexOf(letterIndex)
    if (fromSlot === slotIndex) return false
    const next = [...slots.value]
    const displaced = next[slotIndex] ?? null
    if (fromSlot !== -1) {
      next[fromSlot] = displaced
    }
    next[slotIndex] = letterIndex
    slots.value = next
    return true
  }

  function removeFromSlot(slotIndex: number): boolean {
    if (isBoardLocked.value) return false
    if (slots.value[slotIndex] === null || slots.value[slotIndex] === undefined) return false
    const next = [...slots.value]
    next[slotIndex] = null
    slots.value = next
    return true
  }

  function removeLastLetter(): boolean {
    if (isBoardLocked.value) return false
    for (let i = slots.value.length - 1; i >= 0; i--) {
      if (slots.value[i] !== null) return removeFromSlot(i)
    }
    return false
  }

  function clearWord(): void {
    if (isBoardLocked.value) return
    slots.value = slots.value.map(() => null)
  }

  function activeSource(): PlaySource {
    if (source.value === null) throw new ApiError(NOT_FOUND_STATUS)
    return source.value
  }

  function fail(error: unknown, retryWith: (() => Promise<void>) | null): void {
    if (error instanceof ApiError && error.status === NOT_FOUND_STATUS) {
      status.value = 'notFound'
      return
    }
    if (error instanceof ApiError && error.status === CONFLICT_STATUS) {
      status.value = 'changed'
      return
    }
    retryAction = retryWith
    status.value = 'failed'
  }

  async function run(action: () => Promise<void>, pending: AnagramStatus = 'ready'): Promise<void> {
    const runEpoch = epoch
    busy.value = true
    status.value = pending
    try {
      await action()
      if (runEpoch === epoch) status.value = 'ready'
    } catch (error) {
      if (runEpoch === epoch) fail(error, pending === 'loading' ? null : action)
    } finally {
      if (runEpoch === epoch) busy.value = false
    }
  }

  function reset(): void {
    epoch += 1
    busy.value = false
    title.value = ''
    showAnswers.value = false
    version.value = ''
    items.value = []
    questionOrder.value = []
    currentIndex.value = 0
    slots.value = []
    answers.value = []
    feedback.value = null
    phase.value = 'play'
    result.value = null
    review.value = null
    timer.value = { mode: 'none' }
    startedAt.value = null
    clockHeld.value = false
    pausedElapsedMs = null
    paused = false
    timedOut.value = false
    elapsedSeconds.value = null
    finishing = false
    retryAction = null
  }

  function apply(response: PlayAnagramResponse): void {
    title.value = response.title
    showAnswers.value = response.showAnswers
    version.value = response.version
    timer.value = response.timer
    const order = buildQuestionOrder(response.items.length, Boolean(response.shuffleQuestions))
    questionOrder.value = order
    items.value = mapOriginalToDisplay(response.items, order)
    answers.value = response.items.map(() => null)
    currentIndex.value = 0
    initSlotsFor(0)
    startedAt.value = Date.now()
  }

  async function load(newSource?: PlaySource | null, initial?: PlayAnagramResponse): Promise<void> {
    if (newSource !== undefined) source.value = newSource
    reset()
    const loadFrom = source.value
    if (!isPlaySourceValid(loadFrom)) {
      status.value = 'notFound'
      return
    }
    const runEpoch = epoch
    await run(async () => {
      const response = initial ?? (await playApi.get(loadFrom))
      if (runEpoch !== epoch) return
      if (response.type !== 'anagram') throw new ApiError(NOT_FOUND_STATUS)
      apply(response)
    }, 'loading')
  }

  async function finish(): Promise<void> {
    const runEpoch = epoch
    finishing = true
    try {
      const orderedAnswers = mapAnswersToOriginal(answers.value, questionOrder.value, null)
      const response = await anagramPlayApi.finish(activeSource(), {
        version: version.value,
        answers: orderedAnswers,
      })
      if (runEpoch !== epoch) return
      elapsedSeconds.value = elapsedAtFinish()
      result.value = response.result
      review.value = response.review ? mapOriginalToDisplay(response.review, questionOrder.value) : null
      phase.value = 'result'
    } finally {
      if (runEpoch === epoch) finishing = false
    }
  }

  async function submitStep(): Promise<StepFeedback | null> {
    if (!canSubmitStep.value) return null
    const word = currentAssembledWord()
    const index = currentIndex.value
    answers.value[index] = word

    if (!showAnswers.value) {
      if (isLastWord.value) {
        await run(finish)
      } else {
        currentIndex.value += 1
        initSlotsFor(currentIndex.value)
      }
      return null
    }

    let stepResult: StepFeedback | null = null
    await run(async () => {
      const runEpoch = epoch
      const originalIndex = questionOrder.value[index] ?? index
      const response = await anagramPlayApi.check(activeSource(), {
        version: version.value,
        index: originalIndex,
        answer: word,
      })
      if (runEpoch !== epoch) return
      feedback.value = response
      stepResult = response
    })
    return stepResult
  }

  async function advance(): Promise<void> {
    if (isLocked.value || !isStepChecked.value) return
    if (isLastWord.value) {
      await run(finish)
      return
    }
    currentIndex.value += 1
    initSlotsFor(currentIndex.value)
  }

  async function expire(): Promise<void> {
    if (phase.value === 'result' || timedOut.value || finishing) return
    timedOut.value = true
    await run(finish)
  }

  async function retry(): Promise<void> {
    if (busy.value) return
    const action = retryAction
    if (action === null) return load()
    await run(action)
  }

  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  function holdClock(): void {
    if (startedAt.value === null) return
    startedAt.value = null
    clockHeld.value = true
  }

  function elapsedAtFinish(): number | null {
    if (startedAt.value !== null) return Math.floor((Date.now() - startedAt.value) / MS_PER_SECOND)
    return pausedElapsedMs === null ? null : Math.floor(pausedElapsedMs / MS_PER_SECOND)
  }

  function pauseClock(): void {
    if (paused || phase.value === 'result') return
    paused = true
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    elapsedSeconds.value = Math.floor(pausedElapsedMs / MS_PER_SECOND)
    startedAt.value = null
  }

  function resumeClock(): void {
    if (!paused) return
    paused = false
    if (pausedElapsedMs === null) return
    if (phase.value !== 'result') {
      startedAt.value = Date.now() - pausedElapsedMs
      elapsedSeconds.value = null
    }
    pausedElapsedMs = null
  }

  function restartClock(): void {
    if (startedAt.value === null && !clockHeld.value) return
    if (paused) {
      pausedElapsedMs = 0
      clockHeld.value = false
      return
    }
    startedAt.value = Date.now()
    clockHeld.value = false
  }

  return {
    source,
    title,
    showAnswers,
    version,
    timer,
    items,
    currentIndex,
    slots,
    answers,
    feedback,
    phase,
    status,
    busy,
    result,
    review,
    startedAt,
    timedOut,
    elapsedSeconds,
    clockHeld,
    totalCount,
    currentItem,
    currentLetters,
    pool,
    isWordComplete,
    isStepChecked,
    isLastWord,
    isLocked,
    isBoardLocked,
    canSubmitStep,
    placeLetterInFirstEmpty,
    placeLetterAt,
    removeFromSlot,
    removeLastLetter,
    clearWord,
    submitStep,
    advance,
    apply,
    load,
    finish,
    expire,
    retry,
    holdClock,
    restartClock,
    pauseClock,
    resumeClock,
    dispose,
  }
})
