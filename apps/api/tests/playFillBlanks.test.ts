import { describe, expect, it, vi } from 'vitest'
import { makeFinishFillBlanks, toPlayFillBlanksResponse } from '../src/features/play'
import type { PlayFillBlanksSource, PlayMatchingSource, PlayQuizSource, PlayShuffle, PlayTrueFalseSource, PlayableFillBlanks } from '../src/features/play'
import { AppError } from '../src/shared/errors'
import { secureShuffle } from '../src/shared/utils'
import { makeGetPlayActivity } from './fakes/playActivity'

const TOKEN = 'f'.repeat(22)
const UPDATED_AT = new Date('2026-11-28T10:00:00.000Z')
const VERSION = UPDATED_AT.toISOString()
const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409

const FILL_BLANKS: PlayableFillBlanks = {
  title: 'Франция',
  showAnswers: true,
  gradingScale: 'five',
  timer: { mode: 'limit', seconds: 300 },
  introTheme: 'nataskium-day',
  updatedAt: UPDATED_AT,
  segments: ['Столица Франции — ', ', а река — ', '.'],
  blanks: ['Париж', 'Сена'],
}

const reverse: PlayShuffle = (items) => [...items].reverse()
const NO_QUIZZES: PlayQuizSource = { findByShareToken: async () => null }
const NO_MATCHINGS: PlayMatchingSource = { findByShareToken: async () => null }
const NO_TRUE_FALSES: PlayTrueFalseSource = { findByShareToken: async () => null }

function sourceOf(overrides: Partial<PlayableFillBlanks> = {}): PlayFillBlanksSource & { findByShareToken: ReturnType<typeof vi.fn> } {
  const activity = { ...FILL_BLANKS, ...overrides }
  return { findByShareToken: vi.fn(async (token: string) => (token === TOKEN ? activity : null)) }
}

async function statusOf(promise: Promise<unknown>): Promise<number | null> {
  const error = await promise.then(() => null, (e: unknown) => e)
  return error instanceof AppError ? error.status : null
}

describe('GET: toPlayFillBlanksResponse & makeGetPlayActivity', () => {
  it('плоский ответ с сегментами в порядке учителя, перемешанными словами и без blanks', () => {
    const response = toPlayFillBlanksResponse(FILL_BLANKS, reverse)

    expect(response).toEqual({
      type: 'fillblanks',
      title: 'Франция',
      showAnswers: true,
      version: VERSION,
      timer: { mode: 'limit', seconds: 300 },
      introTheme: 'nataskium-day',
      segments: ['Столица Франции — ', ', а река — ', '.'],
      words: ['Сена', 'Париж'],
    })
    const body = JSON.stringify(response)
    expect(body).not.toContain('"blanks"')
    expect(body).not.toContain('gradingScale')
  })

  it('makeGetPlayActivity: shuffle вызывается на каждый запрос, лишние поля не утекают', async () => {
    const shuffle = vi.fn(secureShuffle) as unknown as PlayShuffle
    const leaky = { ...FILL_BLANKS, id: 'secret-id', teacherId: 'teacher-secret', shareToken: TOKEN, isPublic: true }
    const fillBlanks: PlayFillBlanksSource = { findByShareToken: vi.fn(async (token) => (token === TOKEN ? (leaky as PlayableFillBlanks) : null)) }
    const get = makeGetPlayActivity({
      quizzes: NO_QUIZZES,
      matchings: NO_MATCHINGS,
      trueFalses: NO_TRUE_FALSES,
      fillBlanks,
      groupSort: { findByShareToken: async () => null },
      anagram: { findByShareToken: async () => null },
      flipPairs: { findByShareToken: async () => null },
      crossword: { findByShareToken: async () => null },
      wordSearch: { findByShareToken: async () => null },
      rankOrder: { findByShareToken: async () => null },
      shortAnswer: { findByShareToken: async () => null },
      missingLetters: { findByShareToken: async () => null },
      combo: { findByShareToken: async () => null },
      imageUrl: () => null,
      shuffle,
    })

    const first = await get(TOKEN)
    await get(TOKEN)

    expect(shuffle).toHaveBeenCalledTimes(2)
    if (first.type !== 'fillblanks') throw new Error('expected fillblanks')
    expect([...first.words].sort()).toEqual([...FILL_BLANKS.blanks].sort())

    const body = JSON.stringify(first)
    for (const leak of ['secret-id', 'teacher-secret', 'isPublic', 'shareToken', 'updatedAt', '"blanks"']) {
      expect(body).not.toContain(leak)
    }
  })

  it('невалидный токен — 404 без обращения к БД', async () => {
    const fillBlanks = sourceOf()
    const get = makeGetPlayActivity({
      quizzes: NO_QUIZZES,
      matchings: NO_MATCHINGS,
      trueFalses: NO_TRUE_FALSES,
      fillBlanks,
      groupSort: { findByShareToken: async () => null },
      anagram: { findByShareToken: async () => null },
      flipPairs: { findByShareToken: async () => null },
      crossword: { findByShareToken: async () => null },
      wordSearch: { findByShareToken: async () => null },
      rankOrder: { findByShareToken: async () => null },
      shortAnswer: { findByShareToken: async () => null },
      missingLetters: { findByShareToken: async () => null },
      combo: { findByShareToken: async () => null },
      imageUrl: () => null,
      shuffle: reverse,
    })

    expect(await statusOf(get('../bad'))).toBe(NOT_FOUND_STATUS)
    expect(fillBlanks.findByShareToken).not.toHaveBeenCalled()
  })
})

describe('finishFillBlanks', () => {
  const finishWith = (overrides: Partial<PlayableFillBlanks> = {}) => makeFinishFillBlanks({ fillBlanks: sourceOf(overrides) })

  it('100%, частичный процент и null на всех пропусках через summarizeQuiz', async () => {
    const allRight = await finishWith()(TOKEN, { version: VERSION, answers: ['Париж', 'Сена'] })
    expect(allRight.result).toEqual({ percent: 100, grade: '5', correctCount: 2, partialCount: 0, totalCount: 2 })

    const partial = await finishWith()(TOKEN, { version: VERSION, answers: ['Париж', null] })
    expect(partial.result).toEqual({ percent: 50, grade: '3', correctCount: 1, partialCount: 0, totalCount: 2 })

    const none = await finishWith({ gradingScale: null })(TOKEN, { version: VERSION, answers: [null, null] })
    expect(none.result).toEqual({ percent: 0, grade: null, correctCount: 0, partialCount: 0, totalCount: 2 })
  })

  it('review: { blanks, results } возвращается только при showAnswers = true', async () => {
    const shown = await finishWith({ showAnswers: true })(TOKEN, { version: VERSION, answers: ['Сена', 'Париж'] })
    expect(shown.review).toEqual({ blanks: ['Париж', 'Сена'], results: [false, false] })

    const hidden = await finishWith({ showAnswers: false })(TOKEN, { version: VERSION, answers: ['Париж', 'Сена'] })
    expect('review' in hidden).toBe(false)
  })

  it('устаревшая version даёт 409 раньше проверки длины answers', async () => {
    expect(await statusOf(finishWith()(TOKEN, { version: 'old', answers: ['Париж'] }))).toBe(CONFLICT_STATUS)
  })

  it.each([
    ['меньше пропусков', ['Париж']],
    ['больше пропусков', ['Париж', 'Сена', null]],
    ['неизвестное слово', ['Париж', 'Лондон']],
    ['другой регистр', ['париж', 'Сена']],
    ['пробелы по краям', [' Париж ', 'Сена']],
    ['пустая строка', ['', 'Сена']],
    ['дубль слова', ['Париж', 'Париж']],
  ])('%s — 400 без утечки ответа', async (_name, answers) => {
    const error = await finishWith()(TOKEN, { version: VERSION, answers }).then(() => null, (e: unknown) => e)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).status).toBe(BAD_REQUEST_STATUS)
    expect((error as AppError).message).not.toContain('Париж')
    expect((error as AppError).message).not.toContain('Лондон')
  })

  it('неизвестный или невалидный токен — 404', async () => {
    expect(await statusOf(finishWith()('z'.repeat(22), { version: VERSION, answers: ['Париж', 'Сена'] }))).toBe(NOT_FOUND_STATUS)
    expect(await statusOf(finishWith()('bad', { version: VERSION, answers: ['Париж', 'Сена'] }))).toBe(NOT_FOUND_STATUS)
  })
})
