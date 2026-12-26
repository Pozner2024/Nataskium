import { describe, expect, it, vi } from 'vitest'
import {
  makeCheckAnagram,
  makeFinishAnagram,
  toPlayAnagramResponse,
  type PlayAnagramSource,
  type PlayShuffle,
  type PlayableAnagram,
} from '../src/features/play'
import { scrambleWord } from '../src/features/play/application/scrambleWord'
import { AppError } from '../src/shared/errors'
import { makeGetPlayActivity } from './fakes/playActivity'

const TOKEN = 'a'.repeat(22)
const UPDATED_AT = new Date('2026-12-04T12:00:00.000Z')
const VERSION = UPDATED_AT.toISOString()

const ANAGRAM: PlayableAnagram = {
  title: 'Столицы',
  showAnswers: true,
  gradingScale: 'five',
  timer: { mode: 'none' },
  introTheme: 'nataskium-day',
  updatedAt: UPDATED_AT,
  items: [
    { word: 'Париж', hint: 'Франция' },
    { word: 'Сена', hint: 'Река' },
  ],
}

const identity: PlayShuffle = (items) => [...items]
const EMPTY = { findByShareToken: async () => null }

function sourceOf(overrides: Partial<PlayableAnagram> = {}): PlayAnagramSource {
  const activity = { ...ANAGRAM, ...overrides }
  return { findByShareToken: vi.fn(async (token: string) => (token === TOKEN ? activity : null)) }
}

async function statusOf(promise: Promise<unknown>): Promise<number | null> {
  const error = await promise.then(() => null, (e: unknown) => e)
  return error instanceof AppError ? error.status : null
}

describe('playAnagram', () => {
  it('scrambleWord переводит в верхний регистр и гарантирует отличный от исходного порядок даже при identity shuffle', () => {
    const scrambled = scrambleWord('Париж', identity)
    expect(scrambled.join('')).not.toBe('ПАРИЖ')
    expect([...scrambled].sort()).toEqual(['А', 'Ж', 'И', 'П', 'Р'])
  })

  it('toPlayAnagramResponse и makeGetPlayActivity не содержат исходное слово', async () => {
    const response = toPlayAnagramResponse(ANAGRAM, identity)
    expect(response.type).toBe('anagram')
    expect(JSON.stringify(response)).not.toContain('Париж')
    expect(JSON.stringify(response)).not.toContain('gradingScale')

    const get = makeGetPlayActivity({
      quizzes: EMPTY,
      matchings: EMPTY,
      trueFalses: EMPTY,
      fillBlanks: EMPTY,
      groupSort: EMPTY,
      anagram: sourceOf(),
      flipPairs: EMPTY,
      crossword: EMPTY,
      wordSearch: EMPTY,
      rankOrder: EMPTY,
      shortAnswer: EMPTY,
      missingLetters: { findByShareToken: async () => null },
      combo: EMPTY,
      imageUrl: () => null,
      shuffle: identity,
    })
    const loaded = await get(TOKEN)
    expect(loaded.type).toBe('anagram')
  })

  it('checkAnagram проверяет без учёта регистра и отдаёт 404 при showAnswers: false', async () => {
    const check = makeCheckAnagram({ anagram: sourceOf() })
    expect(await check(TOKEN, { version: VERSION, index: 0, answer: 'ПАРИЖ' })).toEqual({
      correct: true,
      rightWord: 'Париж',
    })
    expect(await check(TOKEN, { version: VERSION, index: 0, answer: 'ЖАРИП' })).toEqual({
      correct: false,
      rightWord: 'Париж',
    })

    const hiddenCheck = makeCheckAnagram({ anagram: sourceOf({ showAnswers: false }) })
    expect(await statusOf(hiddenCheck(TOKEN, { version: VERSION, index: 0, answer: 'ПАРИЖ' }))).toBe(404)
  })

  it('корректно проверяет немецкие слова с ß (Fuß <-> FUSS)', async () => {
    const germanCheck = makeCheckAnagram({
      anagram: sourceOf({
        items: [
          { word: 'Fuß', hint: 'Нога' },
          { word: 'Straße', hint: 'Улица' },
        ],
      }),
    })
    expect(await germanCheck(TOKEN, { version: VERSION, index: 0, answer: 'FUSS' })).toEqual({
      correct: true,
      rightWord: 'Fuß',
    })
    expect(await germanCheck(TOKEN, { version: VERSION, index: 1, answer: 'STRASSE' })).toEqual({
      correct: true,
      rightWord: 'Straße',
    })
  })

  it('finishAnagram считает процент, оценку и скрывает review при showAnswers: false', async () => {
    const finish = makeFinishAnagram({ anagram: sourceOf() })
    const res = await finish(TOKEN, { version: VERSION, answers: ['ПАРИЖ', null] })
    expect(res.result.percent).toBe(50)
    expect(res.result.correctCount).toBe(1)
    expect(res.result.totalCount).toBe(2)
    expect(res.result.grade).not.toBeNull()
    expect(res.review).toEqual([
      { correct: true, rightWord: 'Париж' },
      { correct: false, rightWord: 'Сена' },
    ])

    const finishHidden = makeFinishAnagram({ anagram: sourceOf({ showAnswers: false }) })
    const hiddenRes = await finishHidden(TOKEN, { version: VERSION, answers: ['ПАРИЖ', 'СЕНА'] })
    expect(hiddenRes.result.percent).toBe(100)
    expect(hiddenRes.review).toBeUndefined()

    expect(await statusOf(finish(TOKEN, { version: VERSION, answers: ['ПАРИЖ'] }))).toBe(400)
    expect(await statusOf(finish(TOKEN, { version: '2026-01-01T00:00:00.000Z', answers: ['ПАРИЖ', 'СЕНА'] }))).toBe(409)
  })
})
