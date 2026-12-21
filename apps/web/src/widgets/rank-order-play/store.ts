import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { playApi, type QuizResult } from '@/entities/quiz'
import {
  rankOrderPlayApi,
  type PlayRankOrderFinishResponse,
  type PlayRankOrderItem,
  type PlayRankOrderResponse,
} from '@/entities/rank-order'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'

export type RankOrderPlayStatus = 'loading' | 'ready' | 'notFound' | 'failed'
export type RankOrderPlayPhase = 'playing' | 'result'
export type RankOrderReview = NonNullable<PlayRankOrderFinishResponse['review']>
export type RankOrderCheckError = '' | 'failed' | 'changed'

const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const MS_PER_SECOND = 1000
const WIN_DELAY_MS = 650

export const useRankOrderPlayStore = defineStore('rank-order-play', () => {
  const source = ref<PlaySource | null>(null)
  const status = ref<RankOrderPlayStatus>('loading')
  const phase = ref<RankOrderPlayPhase>('playing')
  const title = ref('')
  const version = ref('')
  const showAnswers = ref(true)
  const isGraded = ref(false)
  const timer = ref<QuizTimer>({ mode: 'none' })
  const prompt = ref('')
  const startLabel = ref('')
  const endLabel = ref('')
  const items = ref<PlayRankOrderItem[]>([])
  const correctPositions = ref<boolean[] | null>(null)
  const isChecking = ref(false)
  const isCompleting = ref(false)
  const checkError = ref<RankOrderCheckError>('')
  const startedAt = ref<number | null>(null)
  const elapsedSeconds = ref<number | null>(null)
  const timedOut = ref(false)
  const result = ref<QuizResult | null>(null)
  const review = ref<RankOrderReview | null>(null)
  const submittedOrder = ref<string[]>([])

  let paused = false
  let pausedElapsedMs: number | null = null
  let pendingTimeout: ReturnType<typeof setTimeout> | null = null
  let epoch = 0

  // Оценка или скрытые ответы: один ответ через finish, без промежуточных проверок
  const isSingleAnswer = computed(() => isGraded.value || !showAnswers.value)

  const correctCount = computed(() => (correctPositions.value ? correctPositions.value.filter(Boolean).length : 0))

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
    version.value = ''
    showAnswers.value = true
    isGraded.value = false
    result.value = null
    review.value = null
    submittedOrder.value = []
    timer.value = { mode: 'none' }
    prompt.value = ''
    startLabel.value = ''
    endLabel.value = ''
    items.value = []
    correctPositions.value = null
    isChecking.value = false
    checkError.value = ''
    startedAt.value = null
    elapsedSeconds.value = null
    timedOut.value = false
    paused = false
    pausedElapsedMs = null
    isCompleting.value = false
  }

  function applyLoaded(response: PlayRankOrderResponse): void {
    clearPendingTimeout()
    title.value = response.title
    version.value = response.version
    showAnswers.value = response.showAnswers
    isGraded.value = response.isGraded
    result.value = null
    review.value = null
    submittedOrder.value = []
    timer.value = response.timer
    prompt.value = response.prompt
    startLabel.value = response.startLabel
    endLabel.value = response.endLabel
    items.value = response.items.map((item) => ({ ...item }))
    correctPositions.value = null
    isChecking.value = false
    checkError.value = ''
    timedOut.value = false
    phase.value = 'playing'
    elapsedSeconds.value = null
    paused = false
    pausedElapsedMs = null
    isCompleting.value = false
    startedAt.value = Date.now()
    status.value = 'ready'
  }

  async function load(nextSource?: PlaySource, initial?: PlayRankOrderResponse): Promise<void> {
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
      if (response.type !== 'rankorder') {
        status.value = 'notFound'
        return
      }
      applyLoaded(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      status.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'failed'
    }
  }

  function moveItem(fromIndex: number, toIndex: number): void {
    if (status.value !== 'ready' || phase.value !== 'playing' || isChecking.value || isCompleting.value) return
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= items.value.length ||
      toIndex >= items.value.length
    ) {
      return
    }
    const next = [...items.value]
    const [moved] = next.splice(fromIndex, 1)
    if (moved === undefined) return
    next.splice(toIndex, 0, moved)
    items.value = next
    correctPositions.value = null
    checkError.value = ''
  }

  async function check(): Promise<void> {
    if (status.value !== 'ready' || phase.value !== 'playing' || isChecking.value || isCompleting.value) return
    const currentSource = source.value
    if (!isPlaySourceValid(currentSource)) return

    isChecking.value = true
    checkError.value = ''
    const startedEpoch = epoch
    const order = items.value.map((item) => item.text)

    try {
      const response = await rankOrderPlayApi.check(currentSource, {
        version: version.value,
        order,
      })
      if (startedEpoch !== epoch || phase.value !== 'playing') return
      correctPositions.value = response.correctPositions
      if (response.allCorrect) {
        isCompleting.value = true
        freezeClock()
        clearPendingTimeout()
        pendingTimeout = setTimeout(() => {
          pendingTimeout = null
          isCompleting.value = false
          phase.value = 'result'
        }, WIN_DELAY_MS)
      }
    } catch (error) {
      if (startedEpoch !== epoch) return
      checkError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'changed' : 'failed'
    } finally {
      if (startedEpoch === epoch) isChecking.value = false
    }
  }

  async function finish(): Promise<void> {
    if (status.value !== 'ready' || phase.value !== 'playing' || isChecking.value || isCompleting.value) return
    const currentSource = source.value
    if (!isPlaySourceValid(currentSource)) return

    isChecking.value = true
    checkError.value = ''
    const startedEpoch = epoch
    const order = items.value.map((item) => item.text)

    try {
      const response = await rankOrderPlayApi.finish(currentSource, { version: version.value, order })
      if (startedEpoch !== epoch || phase.value !== 'playing') return
      result.value = response.result
      review.value = response.review ?? null
      submittedOrder.value = order
      freezeClock()
      phase.value = 'result'
    } catch (error) {
      if (startedEpoch !== epoch) return
      checkError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'changed' : 'failed'
    } finally {
      if (startedEpoch === epoch) isChecking.value = false
    }
  }

  async function restart(): Promise<void> {
    await load()
  }

  function expire(): void {
    if (phase.value === 'result' || isCompleting.value || timedOut.value || isChecking.value) return
    clearPendingTimeout()
    if (isSingleAnswer.value) void finishOnExpire()
    else showTimedOutResult()
  }

  function showTimedOutResult(): void {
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
    phase.value = 'result'
  }

  async function finishOnExpire(): Promise<void> {
    const currentSource = source.value
    const startedEpoch = epoch
    if (!isPlaySourceValid(currentSource)) return showTimedOutResult()
    timedOut.value = true
    isChecking.value = true
    checkError.value = ''
    try {
      const order = items.value.map((item) => item.text)
      const response = await rankOrderPlayApi.finish(currentSource, { version: version.value, order })
      if (startedEpoch !== epoch || phase.value !== 'playing') return
      result.value = response.result
      review.value = response.review ?? null
      submittedOrder.value = order
      showTimedOutResult()
    } catch (error) {
      if (startedEpoch !== epoch || phase.value !== 'playing') return
      timedOut.value = false
      checkError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'changed' : 'failed'
    } finally {
      if (startedEpoch === epoch) isChecking.value = false
    }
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
    version,
    showAnswers,
    isGraded,
    isSingleAnswer,
    result,
    review,
    submittedOrder,
    timer,
    prompt,
    startLabel,
    endLabel,
    items,
    correctPositions,
    correctCount,
    isChecking,
    isCompleting,
    checkError,
    startedAt,
    elapsedSeconds,
    timedOut,
    load,
    moveItem,
    check,
    finish,
    restart,
    expire,
    pauseClock,
    resumeClock,
    dispose,
  }
})
