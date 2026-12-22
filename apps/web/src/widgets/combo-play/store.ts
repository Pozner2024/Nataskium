import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  comboPlayApi,
  type PlayComboAnswer,
  type PlayComboBlock,
  type PlayComboCheckResponse,
  type PlayComboFinishResponse,
  type PlayComboResponse,
} from '@/entities/combo'
import { playApi, type QuizResult } from '@/entities/quiz'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'
import type { ComboPhase, ComboStatus } from './types'

type Review = NonNullable<PlayComboFinishResponse['review']>

const MS_PER_SECOND = 1000
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
export const COMBO_FEEDBACK_CORRECT_MS = 1200
export const COMBO_FEEDBACK_WRONG_MS = 2000
export const COMBO_ADVANCE_MS = 500

function isCheckCorrect(check: PlayComboCheckResponse, answer: PlayComboAnswer | null): boolean {
  if (check.kind === 'quiz') {
    const selected = answer?.kind === 'quiz' ? answer.selected : []
    return selected.length === check.correct.length && selected.every((i) => check.correct.includes(i))
  }
  if (check.kind === 'missingletters') {
    return check.results.every(Boolean)
  }
  if (check.kind === 'rankorder') {
    return check.correctPositions.every(Boolean)
  }
  return check.correct
}

export const useComboPlayStore = defineStore('combo-play', () => {
  const source = ref<PlaySource | null>(null)
  const title = ref('')
  const showAnswers = ref(false)
  const version = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const blocks = ref<PlayComboBlock[]>([])
  const questionOrder = ref<number[]>([])
  const current = ref(0)
  const viewing = ref(0)
  const answers = ref<(PlayComboAnswer | null)[]>([])
  const checked = ref<(PlayComboCheckResponse | null)[]>([])
  const advancing = ref(false)
  const phase = ref<ComboPhase>('question')
  const status = ref<ComboStatus>('loading')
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

  const block = computed(() => blocks.value[viewing.value] ?? null)
  const checkState = computed(() => checked.value[viewing.value] ?? null)
  const isLast = computed(() => current.value === blocks.value.length - 1)
  const canAnswer = computed(
    () =>
      phase.value === 'question' &&
      block.value !== null &&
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

  async function execute(action: () => Promise<void>, pending: ComboStatus = 'ready'): Promise<void> {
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

  function run(action: () => Promise<void>, pending: ComboStatus = 'ready'): Promise<void> {
    const task = execute(action, pending)
    inflight = task
    return task
  }

  function reset(): void {
    epoch += 1
    clearAdvance()
    busy.value = false
    title.value = ''
    blocks.value = []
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

  async function start(newSource?: PlaySource | null, initial?: PlayComboResponse): Promise<void> {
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
      if (response.type !== 'combo') throw new ApiError(NOT_FOUND_STATUS)
      title.value = response.title
      showAnswers.value = response.showAnswers
      version.value = response.version
      timer.value = response.timer
      const order = buildQuestionOrder(response.blocks.length, Boolean(response.shuffleQuestions))
      questionOrder.value = order
      blocks.value = mapOriginalToDisplay(response.blocks, order)
      answers.value = response.blocks.map(() => null)
      checked.value = response.blocks.map(() => null)
      startedAt.value = Date.now()
    }, 'loading')
  }

  async function finish(): Promise<void> {
    const runEpoch = epoch
    finishing = true
    try {
      const orderedAnswers = mapAnswersToOriginal(answers.value, questionOrder.value, null)
      const response = await comboPlayApi.finish(activeSource(), {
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

  async function submit(answer: PlayComboAnswer): Promise<void> {
    if (!canAnswer.value) return
    const index = current.value
    answers.value = answers.value.map((existing, position) => (position === index ? answer : existing))
    if (!showAnswers.value) {
      scheduleAdvance(COMBO_ADVANCE_MS)
      return
    }
    const runEpoch = epoch
    await run(async () => {
      const originalIndex = questionOrder.value[index] ?? index
      const response = await comboPlayApi.check(activeSource(), {
        version: version.value,
        blockIndex: originalIndex,
        answer,
      })
      if (runEpoch !== epoch || timedOut.value) return
      checked.value = checked.value.map((existing, position) => (position === index ? response : existing))
      scheduleAdvance(isCheckCorrect(response, answer) ? COMBO_FEEDBACK_CORRECT_MS : COMBO_FEEDBACK_WRONG_MS)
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
    if (runEpoch !== epoch || (phase.value as ComboPhase) === 'result') return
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
  let paused = false
  let pausedElapsedMs: number | null = null

  function holdClock(): void {
    if (startedAt.value === null) return
    startedAt.value = null
    clockHeld.value = true
  }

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
    scheduleAdvance(COMBO_ADVANCE_MS)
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
    blocks,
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
    block,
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
