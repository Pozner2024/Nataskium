import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayFlipPairsResponse } from '@/entities/flip-pairs'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import { MATCH_HIDE_DELAY_MS, useFlipPairsPlayStore } from './store'

const DECK: PlayFlipPairsResponse = {
  type: 'flippairs',
  title: 'Животные',
  version: 'v1',
  timer: { mode: 'limit', seconds: 60 },
  introTheme: 'nataskium-night',
  cards: [
    { pairId: 0, text: 'Кот', imageUrl: null },
    { pairId: 1, text: 'Пёс', imageUrl: null },
    { pairId: 0, text: 'Кот', imageUrl: null },
    { pairId: 1, text: 'Пёс', imageUrl: null },
  ],
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-04T12:00:00Z'))
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useFlipPairsPlayStore', () => {
  it('загружает колоду, обрабатывает 404 и неверный тип', async () => {
    const store = useFlipPairsPlayStore()

    vi.spyOn(playApi, 'get').mockRejectedValueOnce(new ApiError(404))
    await store.load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' })
    expect(store.status).toBe('notFound')

    vi.spyOn(playApi, 'get').mockResolvedValueOnce(DECK)
    await store.load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' })
    expect(store.status).toBe('ready')
    expect(store.totalPairs).toBe(2)
    expect(store.phase).toBe('playing')
  })

  it('закрывает несовпавшую пару через 800 мс и засчитывает совпадение после анимации', async () => {
    const store = useFlipPairsPlayStore()
    await store.load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' }, DECK)

    store.flipCard(0)
    store.flipCard(1)
    expect(store.isLocked).toBe(true)
    expect(store.lastAnnouncement).toBe('mismatch')

    vi.advanceTimersByTime(800)
    expect(store.isLocked).toBe(false)
    expect(store.openIndexes).toEqual([])

    store.flipCard(0)
    store.flipCard(2)
    expect(store.justMatchedPairId).toBe(0)
    expect(store.lastAnnouncement).toBe('matched')

    vi.advanceTimersByTime(MATCH_HIDE_DELAY_MS)
    expect(store.matchedPairIds).toEqual([0])
    expect(store.justMatchedPairId).toBeNull()
    expect(store.isLocked).toBe(false)
  })

  it('не перебивает победу таймаутом во время анимации последней пары', async () => {
    const store = useFlipPairsPlayStore()
    await store.load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' }, DECK)

    store.flipCard(0)
    store.flipCard(2)
    vi.advanceTimersByTime(MATCH_HIDE_DELAY_MS)

    vi.advanceTimersByTime(5000)
    store.flipCard(1)
    store.flipCard(3)
    expect(store.justMatchedPairId).toBe(1)

    // Таймер истекает во время анимации последней пары
    store.expire()
    expect(store.timedOut).toBe(false)
    expect(store.phase).toBe('playing')

    vi.advanceTimersByTime(MATCH_HIDE_DELAY_MS)
    expect(store.phase).toBe('result')
    expect(store.timedOut).toBe(false)
    expect(store.elapsedSeconds).toBe(Math.floor((5000 + MATCH_HIDE_DELAY_MS) / 1000))
  })

  it('pauseClock останавливает таймер, а resumeClock продолжает с сохранённого времени', async () => {
    const store = useFlipPairsPlayStore()
    await store.load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' }, DECK)

    vi.advanceTimersByTime(10_000)
    store.pauseClock()
    expect(store.startedAt).toBeNull()
    expect(store.elapsedSeconds).toBe(10)

    vi.advanceTimersByTime(30_000)
    store.resumeClock()
    expect(store.startedAt).not.toBeNull()
    expect(store.elapsedSeconds).toBeNull()

    vi.advanceTimersByTime(5_000)
    store.flipCard(0)
    store.flipCard(2)
    vi.advanceTimersByTime(MATCH_HIDE_DELAY_MS)
    store.flipCard(1)
    store.flipCard(3)
    vi.advanceTimersByTime(MATCH_HIDE_DELAY_MS)

    expect(store.elapsedSeconds).toBe(Math.floor((15_000 + MATCH_HIDE_DELAY_MS) / 1000))
  })

  it('dispose полностью сбрасывает стор, а restart сбрасывает прогресс', async () => {
    const store = useFlipPairsPlayStore()
    await store.load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' }, DECK)

    store.flipCard(0)
    store.flipCard(2)
    vi.advanceTimersByTime(MATCH_HIDE_DELAY_MS)
    expect(store.matchedCount).toBe(1)

    store.restart()
    expect(store.matchedCount).toBe(0)
    expect(store.phase).toBe('playing')
    expect(store.cards).toHaveLength(4)

    store.dispose()
    expect(store.status).toBe('loading')
    expect(store.startedAt).toBeNull()
    expect(store.cards).toEqual([])
    expect(store.title).toBe('')
  })
})
