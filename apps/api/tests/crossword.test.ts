import { generateCrosswordLayout } from '@nataskium/shared/crossword'
import type { CrosswordInput } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { parseActivityOutput } from '../src/features/ai/application/parseActivityOutput'
import {
  makeCreateCrossword,
  makeDeleteCrossword,
  makeGetCrossword,
  makeUpdateCrossword,
  type CrosswordRepository,
  type StoredCrossword,
} from '../src/features/crossword'
import { makeCheckCrossword, makeFinishCrossword } from '../src/features/play'
import { makeGetPlayActivity } from './fakes/playActivity'

const QUIZ_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const TEACHER_ID = 'teacher-1'
const SHARE_TOKEN = 'cwtoken123456789012345'

const GENERATED = generateCrosswordLayout(
  [
    { word: 'Ёлка', clue: 'Хвойное дерево' },
    { word: 'Колесо', clue: 'Крутится у машины' },
    { word: 'Окно', clue: 'Проём со стеклом' },
  ],
  1,
)
if (!GENERATED.ok) throw new Error('Test crossword layout failed')

const INPUT: CrosswordInput = {
  title: 'Слова',
  showAnswers: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  content: {
    width: GENERATED.width,
    height: GENERATED.height,
    words: GENERATED.words,
  },
}

const STORED: StoredCrossword = {
  ...INPUT,
  id: QUIZ_ID,
  shareToken: SHARE_TOKEN,
  joinCode: '1234',
  createdAt: new Date('2026-12-05T08:00:00Z'),
  updatedAt: new Date('2026-12-05T08:00:00Z'),
}

function makeRepo(overrides: Partial<CrosswordRepository> = {}): CrosswordRepository {
  return {
    countByTeacher: vi.fn().mockResolvedValue(0),
    groupExists: vi.fn().mockResolvedValue(true),
    findOwned: vi.fn().mockResolvedValue(STORED),
    create: vi.fn().mockResolvedValue(STORED),
    updateOwned: vi.fn().mockResolvedValue(STORED),
    softDeleteOwned: vi.fn().mockResolvedValue(true),
    findByShareToken: vi.fn().mockResolvedValue(STORED),
    ...overrides,
  }
}

describe('crossword CRUD', () => {
  it('создаёт, читает, обновляет и удаляет только свои задания', async () => {
    const repo = makeRepo()
    const created = await makeCreateCrossword({ crossword: repo })(TEACHER_ID, INPUT)
    expect(created.id).toBe(QUIZ_ID)

    const owned = await makeGetCrossword(repo)(TEACHER_ID, QUIZ_ID)
    expect(owned.title).toBe('Слова')

    const foreignRepo = makeRepo({ findOwned: vi.fn().mockResolvedValue(null) })
    await expect(makeGetCrossword(foreignRepo)('other', QUIZ_ID)).rejects.toMatchObject({ status: 404 })

    await makeUpdateCrossword({ crossword: repo })(TEACHER_ID, QUIZ_ID, INPUT)
    expect(repo.updateOwned).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID, INPUT, undefined)

    await makeDeleteCrossword({ crossword: repo })(TEACHER_ID, QUIZ_ID)
    expect(repo.softDeleteOwned).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID)
  })
})

describe('crossword play (get / check / finish)', () => {
  it('getPlayActivity отдаёт геометрию и подсказки без букв и слов', async () => {
    const empty = { findByShareToken: vi.fn().mockResolvedValue(null) }
    const getPlay = makeGetPlayActivity({
      quizzes: empty,
      matchings: empty,
      trueFalses: empty,
      fillBlanks: empty,
      groupSort: empty,
      anagram: empty,
      flipPairs: empty,
      crossword: makeRepo(),
      wordSearch: empty,
      rankOrder: empty,
      shortAnswer: empty,
      missingLetters: { findByShareToken: async () => null },
      combo: empty,
      imageUrl: () => null,
      shuffle: (items) => [...items],
    })

    const play = await getPlay(SHARE_TOKEN)
    expect(play.type).toBe('crossword')
    if (play.type !== 'crossword') return
    expect(play.words).toHaveLength(3)
    expect('word' in play.words[0]!).toBe(false)
    expect(JSON.stringify(play)).not.toContain('Колесо')

    // checkCrossword: ё = е и 409 при старой версии
    const check = makeCheckCrossword({ crossword: makeRepo() })
    expect(await check(SHARE_TOKEN, { version: play.version, wordIndex: 0, answer: 'елка' })).toEqual({ correct: true })
    expect(await check(SHARE_TOKEN, { version: play.version, wordIndex: 0, answer: 'дуб' })).toEqual({ correct: false })
    await expect(check(SHARE_TOKEN, { version: 'stale', wordIndex: 0, answer: 'елка' })).rejects.toMatchObject({ status: 409 })

    // finishCrossword: оценивание + review только при showAnswers: true
    const finish = makeFinishCrossword({ crossword: makeRepo() })
    const res = await finish(SHARE_TOKEN, { version: play.version, answers: ['елка', 'колесо', null] })
    expect(res.result.percent).toBe(66)
    expect(res.review).toHaveLength(3)
    expect(res.review?.[2]).toEqual({ correct: false, word: 'Окно' })

    const hiddenFinish = makeFinishCrossword({
      crossword: makeRepo({ findByShareToken: vi.fn().mockResolvedValue({ ...STORED, showAnswers: false }) }),
    })
    const hiddenRes = await hiddenFinish(SHARE_TOKEN, { version: play.version, answers: ['елка', 'колесо', 'окно'] })
    expect(hiddenRes.result.percent).toBe(100)
    expect(hiddenRes.review).toBeUndefined()
  })
})

describe('AI parseActivityOutput для crossword', () => {
  it('парсит слова и подсказки и дедуплицирует по crosswordKey', () => {
    const raw = JSON.stringify({
      title: 'Космос',
      items: [
        { word: 'Марс', clue: 'Красная планета' },
        { word: 'марс', clue: 'Дубль' },
        { word: 'Луна', clue: 'Спутник Земли' },
        { word: 'Солнце', clue: 'Звезда' },
      ],
    })
    const parsed = parseActivityOutput(raw, {
      kind: 'crossword',
      prompt: 'Космос',
      ageRange: '9-11',
      count: 3,
      language: 'ru',
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok || parsed.data.kind !== 'crossword') return
    expect(parsed.data.items).toHaveLength(3)
  })
})
