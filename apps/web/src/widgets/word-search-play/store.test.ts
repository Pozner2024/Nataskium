import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayWordSearchCheckResponse, PlayWordSearchFinishResponse, PlayWordSearchResponse } from '@/entities/word-search'
import { wordSearchPlayApi } from '@/entities/word-search'
import { useWordSearchPlayStore } from './store'

vi.mock('@/entities/quiz', () => ({ playApi: {} }))
vi.mock('@/entities/word-search', () => ({ wordSearchPlayApi: { check: vi.fn(), finish: vi.fn() } }))
vi.mock('@/shared', () => ({ ApiError: class extends Error {}, isPlaySourceValid: () => true }))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const INITIAL: PlayWordSearchResponse = {
  type: 'wordsearch',
  title: 'Word search',
  showAnswers: false,
  version: 'v1',
  timer: { mode: 'limit', seconds: 10 },
  introTheme: 'nataskium-night',
  width: 6,
  height: 6,
  allowDiagonals: false,
  grid: Array.from({ length: 6 }, () => ['C', 'A', 'T', 'D', 'O', 'G']),
  wordCount: 3,
}
const SEGMENT = { startRow: 0, startCol: 0, endRow: 0, endCol: 2 }
const MATCH = { matched: true, wordIndex: 0, word: 'CAT' }
const FINISHED = { result: { percent: 33, correctCount: 1, partialCount: 0, totalCount: 3, grade: null } }

describe('завершение поиска слов во время проверки отрезка', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('передаёт отрезок из незавершённой проверки при ручном завершении', async () => {
    const store = useWordSearchPlayStore()
    const check = Promise.withResolvers<PlayWordSearchCheckResponse>()
    vi.mocked(wordSearchPlayApi.check).mockReturnValue(check.promise)
    vi.mocked(wordSearchPlayApi.finish).mockResolvedValue(FINISHED)
    await store.load(SOURCE, INITIAL)
    const selection = store.checkSelection(SEGMENT)

    await store.finish()

    expect(wordSearchPlayApi.finish).toHaveBeenCalledWith(SOURCE, { version: 'v1', found: [SEGMENT] })
    expect(store.result).toEqual(FINISHED.result)
    check.resolve(MATCH)
    await expect(selection).resolves.toBeNull()
    expect(store.foundCount).toBe(0)
  })

  it('отправляет единственный итог при истечении времени и раннем ответе проверки', async () => {
    const store = useWordSearchPlayStore()
    const check = Promise.withResolvers<PlayWordSearchCheckResponse>()
    const finish = Promise.withResolvers<PlayWordSearchFinishResponse>()
    vi.mocked(wordSearchPlayApi.check).mockReturnValue(check.promise)
    vi.mocked(wordSearchPlayApi.finish).mockReturnValue(finish.promise)
    await store.load(SOURCE, INITIAL)
    const selection = store.checkSelection(SEGMENT)

    store.expire()
    await store.finish()
    check.resolve(MATCH)
    await selection
    finish.resolve(FINISHED)
    await finish.promise

    expect(store.elapsedSeconds).toBe(10)
    expect(wordSearchPlayApi.finish).toHaveBeenCalledExactlyOnceWith(SOURCE, { version: 'v1', found: [SEGMENT] })
    expect(store.result).toEqual(FINISHED.result)
  })

  it('игнорирует ответ после перезапуска', async () => {
    const store = useWordSearchPlayStore()
    const check = Promise.withResolvers<PlayWordSearchCheckResponse>()
    vi.mocked(wordSearchPlayApi.check).mockReturnValue(check.promise)
    await store.load(SOURCE, INITIAL)
    const selection = store.checkSelection(SEGMENT)
    await store.restart()
    check.resolve(MATCH)

    await expect(selection).resolves.toBeNull()
    expect(store.foundCount).toBe(0)
    expect(store.isChecking).toBe(false)
  })

  it('сохраняет отправленный отрезок для повтора после сетевой ошибки', async () => {
    const store = useWordSearchPlayStore()
    vi.mocked(wordSearchPlayApi.check).mockRejectedValue(new Error('Network error'))
    vi.mocked(wordSearchPlayApi.finish)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(FINISHED)
    await store.load(SOURCE, INITIAL)
    await store.checkSelection(SEGMENT)
    await store.finish()
    await store.finish()

    expect(wordSearchPlayApi.finish).toHaveBeenNthCalledWith(2, SOURCE, { version: 'v1', found: [SEGMENT] })
    expect(store.result).toEqual(FINISHED.result)
  })

  it('expire во время активного finish не ставит ложное timedOut и не перезаписывает часы', async () => {
    const store = useWordSearchPlayStore()
    const finish = Promise.withResolvers<PlayWordSearchFinishResponse>()
    vi.mocked(wordSearchPlayApi.finish).mockReturnValue(finish.promise)
    await store.load(SOURCE, INITIAL)

    const pending = store.finish()
    store.expire()
    finish.resolve(FINISHED)
    await pending

    expect(wordSearchPlayApi.finish).toHaveBeenCalledTimes(1)
    expect(store.timedOut).toBe(false)
    expect(store.phase).toBe('result')
  })

  it('после сбоя ручного завершения лимит времени продолжает действовать', async () => {
    const store = useWordSearchPlayStore()
    vi.mocked(wordSearchPlayApi.finish).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(FINISHED)
    await store.load(SOURCE, INITIAL)
    const startedAt = store.startedAt

    await store.finish()
    expect(store.actionError).toBe('failed')
    expect(store.startedAt).toBe(startedAt)
    expect(store.elapsedSeconds).toBeNull()

    store.expire()
    await vi.waitFor(() => expect(store.phase).toBe('result'))
    expect(store.timedOut).toBe(true)
    expect(store.elapsedSeconds).toBe(10)
  })

  it('время прохождения не включает ожидание ответа сервера', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const store = useWordSearchPlayStore()
      await store.load(SOURCE, INITIAL)
      vi.setSystemTime(Date.now() + 4_000)
      vi.mocked(wordSearchPlayApi.finish).mockImplementationOnce(async () => {
        vi.setSystemTime(Date.now() + 5_000)
        return FINISHED
      })

      await store.finish()

      expect(store.phase).toBe('result')
      expect(store.elapsedSeconds).toBe(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('dispose очищает метаданные и сетку предыдущего задания', async () => {
    const store = useWordSearchPlayStore()
    await store.load(SOURCE, INITIAL)
    store.dispose()

    expect(store.title).toBe('')
    expect(store.version).toBe('')
    expect(store.grid).toEqual([])
    expect(store.wordCount).toBe(0)
    expect(store.timer).toEqual({ mode: 'none' })
  })
})
