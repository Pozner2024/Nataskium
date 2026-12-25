import type { QuizTimer } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { PlayFlipPairsCard, PlayFlipPairsResponse } from '@/entities/flip-pairs'
import { usePlayClock, usePlayLoader, type PlayLoadStatus } from '@/features/play-core'

export type FlipPairsPlayStatus = PlayLoadStatus
export type FlipPairsPlayPhase = 'playing' | 'result'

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
  const phase = ref<FlipPairsPlayPhase>('playing')
  const title = ref('')
  const timer = ref<QuizTimer>({ mode: 'none' })
  const cards = ref<PlayFlipPairsCard[]>([])
  const openIndexes = ref<number[]>([])
  const matchedPairIds = ref<number[]>([])
  const justMatchedPairId = ref<number | null>(null)
  const isLocked = ref(false)
  const timedOut = ref(false)
  const lastAnnouncement = ref<'matched' | 'mismatch' | null>(null)

  // Последняя пара открыта: победа уже засчитана, пауза и конец времени её не меняют
  let isCompleting = false
  let pendingTimeout: ReturnType<typeof setTimeout> | null = null

  const clock = usePlayClock(() => phase.value === 'result' || isCompleting)
  const loader = usePlayLoader({
    type: 'flippairs',
    apply,
    onReset: () => {
      clearPendingTimeout()
      clock.reset()
    },
  })
  const { status } = loader

  const totalPairs = computed(() => Math.floor(cards.value.length / 2))
  const matchedCount = computed(() => matchedPairIds.value.length)

  function clearPendingTimeout(): void {
    if (pendingTimeout !== null) {
      clearTimeout(pendingTimeout)
      pendingTimeout = null
    }
  }

  function clearBoard(): void {
    clearPendingTimeout()
    openIndexes.value = []
    matchedPairIds.value = []
    justMatchedPairId.value = null
    isLocked.value = false
    timedOut.value = false
    lastAnnouncement.value = null
    phase.value = 'playing'
    isCompleting = false
  }

  function apply(response: PlayFlipPairsResponse): void {
    clearBoard()
    title.value = response.title
    timer.value = response.timer
    cards.value = [...response.cards]
    clock.start()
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
        clock.stop()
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
    clearBoard()
    cards.value = shuffleCards(cards.value)
    clock.start()
  }

  function expire(): void {
    if (status.value !== 'ready' || phase.value === 'result' || isCompleting) return
    clearPendingTimeout()
    isLocked.value = false
    justMatchedPairId.value = null
    openIndexes.value = []
    timedOut.value = true
    if (timer.value.mode === 'limit') clock.stopAt(timer.value.seconds)
    else clock.stop()
    phase.value = 'result'
  }

  function dispose(): void {
    loader.dispose()
    clearBoard()
    clock.reset()
    title.value = ''
    timer.value = { mode: 'none' }
    cards.value = []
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
    startedAt: clock.startedAt,
    elapsedSeconds: clock.elapsedSeconds,
    timedOut,
    lastAnnouncement,
    totalPairs,
    matchedCount,
    load: loader.load,
    isCardMatched,
    isCardJustMatched,
    isCardOpen,
    flipCard,
    restart,
    expire,
    pauseClock: clock.pauseClock,
    holdClock: clock.holdClock,
    restartClock: clock.restartClock,
    resumeClock: clock.resumeClock,
    dispose,
  }
})
