import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { QuizResult } from '@/entities/quiz'
import {
  rankOrderPlayApi,
  type PlayRankOrderFinishResponse,
  type PlayRankOrderItem,
  type PlayRankOrderResponse,
} from '@/entities/rank-order'
import { usePlayClock, usePlayLoader, type PlayLoadStatus } from '@/features/play-core'
import { ApiError } from '@/shared'

export type RankOrderPlayStatus = PlayLoadStatus
export type RankOrderPlayPhase = 'playing' | 'result'
export type RankOrderReview = NonNullable<PlayRankOrderFinishResponse['review']>
export type RankOrderCheckError = '' | 'failed' | 'changed'

const CONFLICT_STATUS = 409
const WIN_DELAY_MS = 650

export const useRankOrderPlayStore = defineStore('rank-order-play', () => {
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
  const timedOut = ref(false)
  const result = ref<QuizResult | null>(null)
  const review = ref<RankOrderReview | null>(null)
  const submittedOrder = ref<string[]>([])
  const isOrderFrozen = computed(() => submittedOrder.value.length > 0)

  let pendingTimeout: ReturnType<typeof setTimeout> | null = null

  const clock = usePlayClock(() => phase.value === 'result' || isCompleting.value)
  const loader = usePlayLoader({
    type: 'rankorder',
    apply,
    onReset: () => {
      clearPendingTimeout()
      clock.reset()
    },
  })
  const { source, status } = loader

  // Оценка или скрытые ответы: один ответ через finish, без промежуточных проверок
  const isSingleAnswer = computed(() => isGraded.value || !showAnswers.value)

  const correctCount = computed(() => (correctPositions.value ? correctPositions.value.filter(Boolean).length : 0))

  function clearPendingTimeout(): void {
    if (pendingTimeout !== null) {
      clearTimeout(pendingTimeout)
      pendingTimeout = null
    }
  }

  function clearProgress(): void {
    clearPendingTimeout()
    phase.value = 'playing'
    result.value = null
    review.value = null
    submittedOrder.value = []
    correctPositions.value = null
    isChecking.value = false
    isCompleting.value = false
    checkError.value = ''
    timedOut.value = false
  }

  function apply(response: PlayRankOrderResponse): void {
    clearProgress()
    title.value = response.title
    version.value = response.version
    showAnswers.value = response.showAnswers
    isGraded.value = response.isGraded
    timer.value = response.timer
    prompt.value = response.prompt
    startLabel.value = response.startLabel
    endLabel.value = response.endLabel
    items.value = response.items.map((item) => ({ ...item }))
    clock.start()
  }

  function moveItem(fromIndex: number, toIndex: number): void {
    if (isOrderFrozen.value) return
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
    if (isOrderFrozen.value) return
    if (status.value !== 'ready' || phase.value !== 'playing' || isChecking.value || isCompleting.value) return
    const currentSource = source.value
    if (currentSource === null) return

    isChecking.value = true
    checkError.value = ''
    const isCurrent = loader.track()
    const order = items.value.map((item) => item.text)

    try {
      const response = await rankOrderPlayApi.check(currentSource, {
        version: version.value,
        order,
      })
      if (!isCurrent() || phase.value !== 'playing') return
      correctPositions.value = response.correctPositions
      if (response.allCorrect) {
        isCompleting.value = true
        clock.stop()
        clearPendingTimeout()
        pendingTimeout = setTimeout(() => {
          pendingTimeout = null
          isCompleting.value = false
          phase.value = 'result'
        }, WIN_DELAY_MS)
      }
    } catch (error) {
      if (!isCurrent()) return
      checkError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'changed' : 'failed'
    } finally {
      if (isCurrent()) isChecking.value = false
    }
  }

  async function finish(): Promise<void> {
    if (status.value !== 'ready' || phase.value !== 'playing' || isChecking.value || isCompleting.value) return
    if (isOrderFrozen.value && checkError.value === 'changed') return
    const currentSource = source.value
    if (currentSource === null) return

    isChecking.value = true
    checkError.value = ''
    const isCurrent = loader.track()
    const expiredAtSubmit = isOrderFrozen.value
    const order = expiredAtSubmit ? submittedOrder.value : items.value.map((item) => item.text)
    // Часы идут до успешного ответа: после сбоя отправки лимит времени должен действовать дальше
    const submittedElapsed = clock.elapsedNow() ?? clock.elapsedSeconds.value

    try {
      const response = await rankOrderPlayApi.finish(currentSource, { version: version.value, order })
      if (!isCurrent() || phase.value !== 'playing') return
      result.value = response.result
      review.value = response.review ?? null
      timedOut.value = expiredAtSubmit
      submittedOrder.value = order
      clock.stop()
      clock.elapsedSeconds.value = submittedElapsed
      phase.value = 'result'
    } catch (error) {
      if (!isCurrent()) return
      checkError.value = error instanceof ApiError && error.status === CONFLICT_STATUS ? 'changed' : 'failed'
    } finally {
      if (isCurrent()) isChecking.value = false
    }
  }

  async function restart(): Promise<void> {
    await loader.load()
  }

  function expire(): void {
    if (status.value !== 'ready' || phase.value === 'result' || isCompleting.value || isOrderFrozen.value) return
    if (isChecking.value && !isSingleAnswer.value) return
    clearPendingTimeout()
    if (timer.value.mode === 'limit') clock.stopAt(timer.value.seconds)
    else clock.stop()
    if (!isSingleAnswer.value || source.value === null) {
      timedOut.value = true
      phase.value = 'result'
      return
    }
    // После ошибки сети повторяем именно тот порядок, который был на момент окончания времени.
    submittedOrder.value = items.value.map((item) => item.text)
    if (!isChecking.value) void finish()
  }

  function dispose(): void {
    loader.dispose()
    clearProgress()
    clock.reset()
    title.value = ''
    version.value = ''
    showAnswers.value = true
    isGraded.value = false
    timer.value = { mode: 'none' }
    prompt.value = ''
    startLabel.value = ''
    endLabel.value = ''
    items.value = []
  }

  return {
    status,
    phase,
    title,
    version,
    showAnswers,
    isGraded,
    isSingleAnswer,
    isOrderFrozen,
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
    startedAt: clock.startedAt,
    elapsedSeconds: clock.elapsedSeconds,
    timedOut,
    load: loader.load,
    moveItem,
    check,
    finish,
    restart,
    expire,
    pauseClock: clock.pauseClock,
    holdClock: clock.holdClock,
    restartClock: clock.restartClock,
    resumeClock: clock.resumeClock,
    dispose,
  }
})
