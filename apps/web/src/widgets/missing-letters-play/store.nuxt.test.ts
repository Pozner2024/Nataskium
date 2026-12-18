import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  missingLettersPlayApi,
  type PlayMissingLettersResponse,
} from '@/entities/missing-letters'
import { CORRECT_ADVANCE_MS, SILENT_ADVANCE_MS, useMissingLettersPlayStore } from './store'

const SOURCE = { kind: 'share' as const, token: 'a'.repeat(22) }

function wordsInitial(showAnswers: boolean): PlayMissingLettersResponse {
  return {
    type: 'missingletters',
    title: 'Слова',
    showAnswers,
    shuffleQuestions: false,
    version: '2026-12-13T10:00:00.000Z',
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    answerMode: 'choices',
    content: {
      format: 'words',
      items: [
        { segments: ['м', 'локо'], hint: '', imageUrl: null, choices: [['о', 'а', 'е']] },
        { segments: ['к', 'рова'], hint: '', imageUrl: null, choices: [['о', 'а', 'у']] },
      ],
    },
  }
}

describe('useMissingLettersPlayStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('words + showAnswers=true: при верном ответе автоматически переходит на следующее слово, при ошибке ждёт клика', async () => {
    const store = useMissingLettersPlayStore()
    await store.start(SOURCE, wordsInitial(true))

    vi.spyOn(missingLettersPlayApi, 'check').mockResolvedValueOnce({
      results: [true],
      correctAnswers: ['о'],
    })

    store.setWordGapAnswer(0, 'о')
    await store.submitWord()
    expect(store.advancing).toBe(true)
    expect(store.current).toBe(0)

    vi.advanceTimersByTime(CORRECT_ADVANCE_MS)
    expect(store.advancing).toBe(false)
    expect(store.current).toBe(1)

    vi.spyOn(missingLettersPlayApi, 'check').mockResolvedValueOnce({
      results: [false],
      correctAnswers: ['о'],
    })
    store.setWordGapAnswer(0, 'а')
    await store.submitWord()
    expect(store.advancing).toBe(false)
    expect(store.canAdvanceWord).toBe(true)

    const finishSpy = vi.spyOn(missingLettersPlayApi, 'finish').mockResolvedValueOnce({
      result: { correctCount: 1, partialCount: 0, totalCount: 2, percent: 50, grade: null },
      review: { results: [true, false], correctAnswers: ['о', 'о'] },
    })
    await store.advanceWord()
    expect(finishSpy).toHaveBeenCalledWith(SOURCE, {
      version: '2026-12-13T10:00:00.000Z',
      answers: ['о', 'а'],
    })
    expect(store.phase).toBe('result')
    expect(store.wordReview).toHaveLength(2)
  })

  it('words + showAnswers=false: переходит к следующему слову без вызова check', async () => {
    const store = useMissingLettersPlayStore()
    await store.start(SOURCE, wordsInitial(false))

    const checkSpy = vi.spyOn(missingLettersPlayApi, 'check')
    store.setWordGapAnswer(0, 'о')
    await store.submitWord()
    expect(checkSpy).not.toHaveBeenCalled()
    expect(store.advancing).toBe(true)

    vi.advanceTimersByTime(SILENT_ADVANCE_MS)
    expect(store.current).toBe(1)
  })
})
