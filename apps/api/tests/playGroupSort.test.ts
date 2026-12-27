import { describe, expect, it, vi } from 'vitest'
import {
  makeFinishGroupSort,
  toPlayGroupSortResponse,
  type PlayGroupSortSource,
  type PlayShuffle,
  type PlayableGroupSort,
} from '../src/features/play'
import { AppError } from '../src/shared/errors'
import { secureShuffle } from '../src/shared/utils'
import { makeGetPlayActivity } from './fakes/playActivity'

const TOKEN = 'g'.repeat(22)
const UPDATED_AT = new Date('2026-12-04T10:00:00.000Z')
const VERSION = UPDATED_AT.toISOString()

const GROUP_SORT: PlayableGroupSort = {
  title: 'Фрукты и овощи',
  showAnswers: true,
  gradingScale: 'five',
  timer: { mode: 'none' },
  introTheme: 'nataskium-day',
  updatedAt: UPDATED_AT,
  groups: [
    { name: 'Фрукты', items: ['Яблоко', 'Груша'] },
    { name: 'Овощи', items: ['Морковь', 'Огурец'] },
  ],
}

const reverse: PlayShuffle = (items) => [...items].reverse()
const EMPTY = { findByShareToken: async () => null }

function sourceOf(overrides: Partial<PlayableGroupSort> = {}): PlayGroupSortSource {
  const activity = { ...GROUP_SORT, ...overrides }
  return { findByShareToken: vi.fn(async (token: string) => (token === TOKEN ? activity : null)) }
}

async function statusOf(promise: Promise<unknown>): Promise<number | null> {
  const error = await promise.then(() => null, (e: unknown) => e)
  return error instanceof AppError ? error.status : null
}

describe('playGroupSort', () => {
  it('toPlayGroupSortResponse отдаёт названия групп и перемешанные карточки без связей', () => {
    const response = toPlayGroupSortResponse(GROUP_SORT, reverse)
    expect(response).toEqual({
      type: 'groupsort',
      title: 'Фрукты и овощи',
      showAnswers: true,
      version: VERSION,
      timer: { mode: 'none' },
      introTheme: 'nataskium-day',
      groups: ['Фрукты', 'Овощи'],
      items: ['Огурец', 'Морковь', 'Груша', 'Яблоко'],
    })
    const body = JSON.stringify(response)
    expect(body).not.toContain('gradingScale')
  })

  it('makeGetPlayActivity вызывает shuffle на каждый запрос', async () => {
    const shuffle = vi.fn(secureShuffle) as unknown as PlayShuffle
    const get = makeGetPlayActivity({
      quizzes: EMPTY,
      matchings: EMPTY,
      trueFalses: EMPTY,
      fillBlanks: EMPTY,
      groupSort: sourceOf(),
      anagram: EMPTY,
      flipPairs: EMPTY,
      crossword: EMPTY,
      wordSearch: EMPTY,
      rankOrder: EMPTY,
      shortAnswer: EMPTY,
      missingLetters: { findByShareToken: async () => null },
      combo: EMPTY,
      imageUrl: () => null,
      shuffle,
    })

    const first = await get(TOKEN)
    await get(TOKEN)
    expect(shuffle).toHaveBeenCalledTimes(2)
    expect(first.type).toBe('groupsort')
  })

  it('finishGroupSort считает процент, оценку и отдаёт review при showAnswers: true', async () => {
    const finish = makeFinishGroupSort({ groupSort: sourceOf() })
    const res = await finish(TOKEN, {
      version: VERSION,
      answers: [
        { item: 'Яблоко', groupIndex: 0 },
        { item: 'Груша', groupIndex: 1 },
        { item: 'Морковь', groupIndex: 1 },
        { item: 'Огурец', groupIndex: null },
      ],
    })

    expect(res.result.percent).toBe(50)
    expect(res.result.correctCount).toBe(2)
    expect(res.result.totalCount).toBe(4)
    expect(res.result.grade).not.toBeNull()
    expect(res.review).toEqual([
      { item: 'Яблоко', correct: true, correctGroupIndex: 0 },
      { item: 'Груша', correct: false, correctGroupIndex: 0 },
      { item: 'Морковь', correct: true, correctGroupIndex: 1 },
      { item: 'Огурец', correct: false, correctGroupIndex: 1 },
    ])
  })

  it('finishGroupSort скрывает review при showAnswers: false', async () => {
    const finish = makeFinishGroupSort({ groupSort: sourceOf({ showAnswers: false }) })
    const res = await finish(TOKEN, {
      version: VERSION,
      answers: [
        { item: 'Яблоко', groupIndex: 0 },
        { item: 'Груша', groupIndex: 0 },
        { item: 'Морковь', groupIndex: 1 },
        { item: 'Огурец', groupIndex: 1 },
      ],
    })

    expect(res.result.percent).toBe(100)
    expect(res.review).toBeUndefined()
  })

  it('finishGroupSort возвращает 409 при старой версии и 400 на невалидные ответы', async () => {
    const finish = makeFinishGroupSort({ groupSort: sourceOf() })
    expect(
      await statusOf(
        finish(TOKEN, {
          version: '2026-01-01T00:00:00.000Z',
          answers: [
            { item: 'Яблоко', groupIndex: 0 },
            { item: 'Груша', groupIndex: 0 },
            { item: 'Морковь', groupIndex: 1 },
            { item: 'Огурец', groupIndex: 1 },
          ],
        }),
      ),
    ).toBe(409)

    expect(
      await statusOf(
        finish(TOKEN, {
          version: VERSION,
          answers: [
            { item: 'Яблоко', groupIndex: 0 },
            { item: 'Неизвестно', groupIndex: 0 },
            { item: 'Морковь', groupIndex: 1 },
            { item: 'Огурец', groupIndex: 1 },
          ],
        }),
      ),
    ).toBe(400)

    expect(
      await statusOf(
        finish(TOKEN, {
          version: VERSION,
          answers: [
            { item: 'Яблоко', groupIndex: 3 },
            { item: 'Груша', groupIndex: 0 },
            { item: 'Морковь', groupIndex: 1 },
            { item: 'Огурец', groupIndex: 1 },
          ],
        }),
      ),
    ).toBe(400)
  })
})
