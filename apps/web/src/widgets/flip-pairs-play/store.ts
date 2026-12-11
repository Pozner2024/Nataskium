import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { PlayFlipPairsCard, PlayFlipPairsResponse } from '@/entities/flip-pairs'
import { playApi } from '@/entities/quiz'
import { ApiError, isPlaySourceValid, type PlaySource } from '@/shared'

export type FlipPairsPlayStatus = 'loading' | 'ready' | 'notFound' | 'failed'
export type FlipPairsPlayPhase = 'playing' | 'result'

const NOT_FOUND_STATUS = 404
const MS_PER_SECOND = 1000
const MISMATCH_DELAY_MS = 800
export const MATCH_HIDE_DELAY_MS = 2350

function shuffleCards<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const current = copy[i]
    const picked = copy[j]
    if (current !== undefined && picked !== undefined) {
      copy[i] = picked
      copy[j] = current
    }
  }
  return copy
}

export const useFlipPairsPlayStore = defineStore('flip-pairs-play', () => {
  const source = ref<PlaySource | null>(null)
  const status = ref<FlipPairsPlayStatus>('loading')
  const phase = ref<FlipPairsPlayPhase>('playing')
  const title = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const cards = ref<PlayFlipPairsCard[]>([])
  const openIndexes = ref<number[]>([])
  const matchedPairIds = ref<number[]>([])
  const justMatchedPairId = ref<number | null>(null)
  const isLocked = ref(false)
  const startedAt = ref<number | null>(null)
  const elapsedSeconds = ref<number | null>(null)
  const timedOut = ref(false)
  const lastAnnouncement = ref<'matched' | 'mismatch' | null>(null)

  let paused = false
  let pausedElapsedMs: number | null = null
  let isCompleting = false
  let pendingTimeout: ReturnType<typeof setTimeout> | null = null
  let epoch = 0

  const totalPairs = computed(() => Math.floor(cards.value.length / 2))
  const matchedCount = computed(() => matchedPairIds.value.length)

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
    timer.value = { mode: 'none' }
    cards.value = []
    openIndexes.value = []
    matchedPairIds.value = []
    justMatchedPairId.value = null
    isLocked.value = false
    startedAt.value = null
    elapsedSeconds.value = null
    timedOut.value = false
    lastAnnouncement.value = null
    paused = false
    pausedElapsedMs = null
    isCompleting = false
  }

  function applyLoaded(response: PlayFlipPairsResponse): void {
    clearPendingTimeout()
    title.value = response.title
    timer.value = response.timer
    cards.value = [...response.cards]
    openIndexes.value = []
    matchedPairIds.value = []
    justMatchedPairId.value = null
    isLocked.value = false
    timedOut.value = false
    lastAnnouncement.value = null
    phase.value = 'playing'
    elapsedSeconds.value = null
    paused = false
    pausedElapsedMs = null
    isCompleting = false
    startedAt.value = Date.now()
    status.value = 'ready'
  }

  async function load(nextSource?: PlaySource, initial?: PlayFlipPairsResponse): Promise<void> {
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
      if (response.type !== 'flippairs') {
        status.value = 'notFound'
        return
      }
      applyLoaded(response)
    } catch (error) {
      if (startedEpoch !== epoch) return
      status.value = error instanceof ApiError && error.status === NOT_FOUND_STATUS ? 'notFound' : 'failed'
    }
  }

  function isCardMatched(index: number): boolean {
    const card = cards.value[index]
    return card !== undefined && matchedPairIds.value.includes(card.pairId)
  }

  function isCardJustMatched(index: number): boolean {
    const card = cards.value[index]
    return card !== undefined && justMatchedPairId.value === card.pairId
  }

  function isCardOpen(index: number): boolean {
    return openIndexes.value.includes(index) || isCardMatched(index)
  }

  function flipCard(index: number): void {
    if (status.value !== 'ready' || phase.value !== 'playing' || isLocked.value) return
    const card = cards.value[index]
    if (card === undefined) return
    if (isCardMatched(index) || openIndexes.value.includes(index)) return

    const nextOpen = [...openIndexes.value, index]
    openIndexes.value = nextOpen
    lastAnnouncement.value = null

    if (nextOpen.length < 2) return

    const firstIndex = nextOpen[0]
    const secondIndex = nextOpen[1]
    if (firstIndex === undefined || secondIndex === undefined) return
    const first = cards.value[firstIndex]
    const second = cards.value[secondIndex]
    if (first === undefined || second === undefined) return

    if (first.pairId === second.pairId) {
      const pairId = first.pairId
      const willComplete = matchedPairIds.value.length + 1 >= totalPairs.value
      isLocked.value = true
      justMatchedPairId.value = pairId
      lastAnnouncement.value = 'matched'
      if (willComplete) {
        isCompleting = true
        freezeClock()
      }
      clearPendingTimeout()
      pendingTimeout = setTimeout(() => {
        pendingTimeout = null
        matchedPairIds.value = [...matchedPairIds.value, pairId]
        justMatchedPairId.value = null
        openIndexes.value = []
        isLocked.value = false
        if (matchedPairIds.value.length >= totalPairs.value) {
          isCompleting = false
          phase.value = 'result'
        }
      }, MATCH_HIDE_DELAY_MS)
      return
    }

    isLocked.value = true
    lastAnnouncement.value = 'mismatch'
    clearPendingTimeout()
    pendingTimeout = setTimeout(() => {
      pendingTimeout = null
      openIndexes.value = []
      isLocked.value = false
    }, MISMATCH_DELAY_MS)
  }

  function restart(): void {
    clearPendingTimeout()
    cards.value = shuffleCards(cards.value)
    openIndexes.value = []
    matchedPairIds.value = []
    justMatchedPairId.value = null
    isLocked.value = false
    timedOut.value = false
    lastAnnouncement.value = null
    phase.value = 'playing'
    elapsedSeconds.value = null
    paused = false
    pausedElapsedMs = null
    isCompleting = false
    startedAt.value = Date.now()
  }

  function expire(): void {
    if (phase.value === 'result' || isCompleting) return
    clearPendingTimeout()
    isLocked.value = false
    justMatchedPairId.value = null
    openIndexes.value = []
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

  function pauseClock(): void {
    if (paused || phase.value === 'result' || isCompleting) return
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
    if (phase.value !== 'result' && !isCompleting) {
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
    timer,
    cards,
    openIndexes,
    matchedPairIds,
    justMatchedPairId,
    isLocked,
    startedAt,
    elapsedSeconds,
    timedOut,
    lastAnnouncement,
    totalPairs,
    matchedCount,
    load,
    isCardMatched,
    isCardJustMatched,
    isCardOpen,
    flipCard,
    restart,
    expire,
    pauseClock,
    resumeClock,
    dispose,
  }
})
