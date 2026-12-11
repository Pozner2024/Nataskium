import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { playApi, type QuizResult } from '@/entities/quiz'
import {
  shortAnswerPlayApi,
  type PlayShortAnswerFinishResponse,
  type PlayShortAnswerQuestion,
  type PlayShortAnswerResponse,
} from '@/entities/short-answer'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import type { ShortAnswerCheckState, ShortAnswerPhase, ShortAnswerStatus } from './types'

type Review = NonNullable<PlayShortAnswerFinishResponse['review']>

const MS_PER_SECOND = 1000
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
// Пауза при показе результата (при ошибке чуть дольше, чтобы успеть прочитать правильный ответ)
export const ANSWER_FEEDBACK_CORRECT_MS = 1200
export const ANSWER_FEEDBACK_WRONG_MS = 2000
export const ANSWER_ADVANCE_MS = 500

export const useShortAnswerPlayStore = defineStore('short-answer-play', () => {
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const questions = ref<PlayShortAnswerQuestion[]>([])
  const questionOrder = ref<number[]>([])
  const current = ref(0)
  const viewing = ref(0)
  const answers = ref<(string | null)[]>([])
  const checked = ref<(ShortAnswerCheckState | null)[]>([])
  const advancing = ref(false)
  const phase = ref<ShortAnswerPhase>('question')
  const status = ref<ShortAnswerStatus>('loading')
  const busy = ref(false)
  const result = ref<QuizResult | null>(null)
  const review = ref<Review | null>(null)
  const startedAt = ref<number | null>(null)
  const timedOut = ref(false)
  const elapsedSeconds = ref<number | null>(null)
  let retryAction: (() => Promise<void>) | null = null
  let epoch = 0
  let inflight: Promise<void> = Promise.resolve()
  let finishing = false
  let advanceTimer: ReturnType<typeof setTimeout> | null = null
  let advanceHeld = false

  const question = computed(() => questions.value[viewing.value] ?? null)
  const checkState = computed(() => checked.value[viewing.value] ?? null)
  const isLast = computed(() => current.value === questions.value.length - 1)
  const canAnswer = computed(
    () =>
      phase.value === 'question' &&
      question.value !== null &&
      viewing.value === current.value &&
      !busy.value &&
      !advancing.value &&
      !timedOut.value &&
      status.value === 'ready',
  )
  const canNavigate = computed(
    () => phase.value === 'question' && !busy.value && !advancing.value && !timedOut.value && status.value === 'ready',
  )
  const canPrev = computed(() => canNavigate.value && viewing.value > 0)
  const canForward = computed(() => canNavigate.value && viewing.value < current.value)

  function clearAdvance(): void {
    if (advanceTimer !== null) clearTimeout(advanceTimer)
    advanceTimer = null
    advanceHeld = false
    advancing.value = false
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

  async function execute(action: () => Promise<void>, pending: ShortAnswerStatus = 'ready'): Promise<void> {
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

  function run(action: () => Promise<void>, pending: ShortAnswerStatus = 'ready'): Promise<void> {
    const task = execute(action, pending)
    inflight = task
    return task
  }

  function reset(): void {
    epoch += 1
    clearAdvance()
    busy.value = false
    title.value = ''
    questions.value = []
    questionOrder.value = []
    current.value = 0
    viewing.value = 0
    answers.value = []
    checked.value = []
    phase.value = 'question'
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

  async function start(newSource?: PlaySource | null, initial?: PlayShortAnswerResponse): Promise<void> {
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
      if (response.type !== 'shortanswer') throw new ApiError(NOT_FOUND_STATUS)
      title.value = response.title
      showAnswers.value = response.showAnswers
      version.value = response.version
      timer.value = response.timer
      const order = buildQuestionOrder(response.questions.length, Boolean(response.shuffleQuestions))
      questionOrder.value = order
      questions.value = mapOriginalToDisplay(response.questions, order)
      answers.value = response.questions.map(() => null)
      checked.value = response.questions.map(() => null)
      startedAt.value = Date.now()
    }, 'loading')
  }

  async function finish(): Promise<void> {
    const runEpoch = epoch
    finishing = true
    try {
      const orderedAnswers = mapAnswersToOriginal(answers.value, questionOrder.value, null)
      const response = await shortAnswerPlayApi.finish(activeSource(), {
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

  function advance(): void {
    advancing.value = false
    advanceTimer = null
    if (isLast.value) {
      void run(finish)
      return
    }
    current.value += 1
    viewing.value = current.value
  }

  function scheduleAdvance(delayMs: number): void {
    advancing.value = true
    if (paused) {
      advanceHeld = true
      return
    }
    advanceTimer = setTimeout(advance, delayMs)
  }

  async function submit(rawAnswer: string): Promise<void> {
    if (!canAnswer.value) return
    const trimmed = rawAnswer.trim()
    if (trimmed === '') return
    const index = current.value
    answers.value = answers.value.map((existing, position) => (position === index ? trimmed : existing))
    if (!showAnswers.value) {
      scheduleAdvance(ANSWER_ADVANCE_MS)
      return
    }
    const runEpoch = epoch
    await run(async () => {
      const originalIndex = questionOrder.value[index] ?? index
      const response = await shortAnswerPlayApi.check(activeSource(), {
        version: version.value,
        questionIndex: originalIndex,
        answer: trimmed,
      })
      if (runEpoch !== epoch || timedOut.value) return
      checked.value = checked.value.map((existing, position) => (position === index ? response : existing))
      scheduleAdvance(response.correct ? ANSWER_FEEDBACK_CORRECT_MS : ANSWER_FEEDBACK_WRONG_MS)
    })
  }

  function prev(): void {
    if (canPrev.value) viewing.value -= 1
  }

  function forward(): void {
    if (canForward.value) viewing.value += 1
  }

  function dispose(): void {
    reset()
    status.value = 'loading'
  }

  async function expire(): Promise<void> {
    if (phase.value === 'result' || timedOut.value || finishing) return
    timedOut.value = true
    clearAdvance()
    const runEpoch = epoch
    await inflight
    if (runEpoch !== epoch || (phase.value as ShortAnswerPhase) === 'result') return
    await run(finish)
  }

  async function retry(): Promise<void> {
    if (busy.value) return
    if (timedOut.value && phase.value !== 'result') return run(finish)
    const action = retryAction
    if (action === null) return start()
    await run(action)
  }

  const clockHeld = ref(false)

  function holdClock(): void {
    if (startedAt.value === null) return
    startedAt.value = null
    clockHeld.value = true
  }

  let paused = false
  let pausedElapsedMs: number | null = null

  function elapsedAtFinish(): number | null {
    if (startedAt.value !== null) return Math.floor((Date.now() - startedAt.value) / MS_PER_SECOND)
    return pausedElapsedMs === null ? null : Math.floor(pausedElapsedMs / MS_PER_SECOND)
  }

  function holdAdvance(): void {
    if (advanceTimer === null) return
    clearTimeout(advanceTimer)
    advanceTimer = null
    advanceHeld = true
  }

  function releaseAdvance(): void {
    if (!advanceHeld) return
    advanceHeld = false
    scheduleAdvance(ANSWER_ADVANCE_MS)
  }

  function pauseClock(): void {
    if (paused || phase.value === 'result') return
    paused = true
    holdAdvance()
    if (startedAt.value === null) return
    pausedElapsedMs = Date.now() - startedAt.value
    elapsedSeconds.value = Math.floor(pausedElapsedMs / MS_PER_SECOND)
    startedAt.value = null
  }

  function resumeClock(): void {
    if (!paused) return
    paused = false
    releaseAdvance()
    if (pausedElapsedMs === null) return
    if (!(phase.value === 'result')) {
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
    timer,
    questions,
    current,
    viewing,
    answers,
    checked,
    checkState,
    advancing,
    phase,
    status,
    busy,
    result,
    review,
    startedAt,
    timedOut,
    elapsedSeconds,
    question,
    isLast,
    canAnswer,
    canPrev,
    canForward,
    start,
    submit,
    prev,
    forward,
    expire,
    retry,
    dispose,
    holdClock,
    restartClock,
    pauseClock,
    resumeClock,
  }
})
