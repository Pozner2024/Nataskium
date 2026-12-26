import { MAX_ACTIVITIES_PER_TEACHER, type WordSearchInput } from '@nataskium/shared/schemas'
import { generateWordSearchLayout, wordSearchEndCell } from '@nataskium/shared/word-search'
import { describe, expect, it, vi } from 'vitest'
import {
  makeCheckWordSearch,
  makeFinishWordSearch,
  toPlayWordSearchResponse,
} from '../src/features/play'
import {
  makeCreateWordSearch,
  makeDeleteWordSearch,
  makeGetWordSearch,
  makeUpdateWordSearch,
  type StoredWordSearch,
  type WordSearchRepository,
} from '../src/features/wordSearch'
import { makeGetPlayActivity } from './fakes/playActivity'

const QUIZ_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const TEACHER_ID = 'teacher-1'
const SHARE_TOKEN = 'wstoken123456789012345'

const GENERATED = generateWordSearchLayout(['Космос', 'Луна', 'Звезда'], { allowDiagonals: true }, 1)
if (!GENERATED.ok) throw new Error('Test word search layout failed')

const INPUT: WordSearchInput = {
  title: 'Космос',
  showAnswers: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  content: {
    width: GENERATED.width,
    height: GENERATED.height,
    allowDiagonals: GENERATED.allowDiagonals,
    grid: GENERATED.grid,
    words: GENERATED.words,
  },
}

const STORED: StoredWordSearch = {
  ...INPUT,
  id: QUIZ_ID,
  shareToken: SHARE_TOKEN,
  joinCode: '1234',
  createdAt: new Date('2026-12-05T08:00:00Z'),
  updatedAt: new Date('2026-12-05T08:00:00Z'),
}

const VERSION = STORED.updatedAt.toISOString()

function makeRepo(overrides: Partial<WordSearchRepository> = {}): WordSearchRepository {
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

describe('wordSearch CRUD', () => {
  it('создаёт, читает, обновляет и удаляет только свои задания', async () => {
    const repo = makeRepo()
    const created = await makeCreateWordSearch({ wordSearch: repo })(TEACHER_ID, INPUT)
    expect(created.id).toBe(QUIZ_ID)

    const owned = await makeGetWordSearch(repo)(TEACHER_ID, QUIZ_ID)
    expect(owned.title).toBe('Космос')

    await makeUpdateWordSearch({ wordSearch: repo })(TEACHER_ID, QUIZ_ID, INPUT)
    expect(repo.updateOwned).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID, INPUT, undefined)

    await makeDeleteWordSearch({ wordSearch: repo })(TEACHER_ID, QUIZ_ID)
    expect(repo.softDeleteOwned).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID)
  })

  it('возвращает 404 при обращении к чужому или отсутствующему заданию', async () => {
    const foreignRepo = makeRepo({
      findOwned: vi.fn().mockResolvedValue(null),
      updateOwned: vi.fn().mockResolvedValue(null),
      softDeleteOwned: vi.fn().mockResolvedValue(false),
    })

    await expect(makeGetWordSearch(foreignRepo)('other-teacher', QUIZ_ID)).rejects.toMatchObject({ status: 404 })
    await expect(makeUpdateWordSearch({ wordSearch: foreignRepo })('other-teacher', QUIZ_ID, INPUT)).rejects.toMatchObject({
      status: 404,
    })
    await expect(makeDeleteWordSearch({ wordSearch: foreignRepo })('other-teacher', QUIZ_ID)).rejects.toMatchObject({
      status: 404,
    })
  })

  it('возвращает 409 при превышении лимита заданий и 400 при неизвестной группе', async () => {
    const limitRepo = makeRepo({ countByTeacher: vi.fn().mockResolvedValue(MAX_ACTIVITIES_PER_TEACHER) })
    await expect(makeCreateWordSearch({ wordSearch: limitRepo })(TEACHER_ID, INPUT)).rejects.toMatchObject({ status: 409 })
    expect(limitRepo.create).not.toHaveBeenCalled()

    const noGroupRepo = makeRepo({ groupExists: vi.fn().mockResolvedValue(false) })
    await expect(makeCreateWordSearch({ wordSearch: noGroupRepo })(TEACHER_ID, INPUT)).rejects.toMatchObject({ status: 400 })
    await expect(makeUpdateWordSearch({ wordSearch: noGroupRepo })(TEACHER_ID, QUIZ_ID, INPUT)).rejects.toMatchObject({
      status: 400,
    })
  })
})

describe('toPlayWordSearchResponse и getPlayActivity', () => {
  it('отдаёт сетку и wordCount без координат слов и лишних полей', async () => {
    const direct = toPlayWordSearchResponse(STORED)
    expect(direct).toEqual({
      type: 'wordsearch',
      title: STORED.title,
      showAnswers: true,
      version: VERSION,
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      width: GENERATED.width,
      height: GENERATED.height,
      allowDiagonals: true,
      grid: GENERATED.grid,
      wordCount: 3,
    })

    const json = JSON.stringify(direct)
    expect(json).not.toContain('"words"')
    expect(json).not.toContain('"direction"')
    expect(json).not.toContain('"row"')
    expect(json).not.toContain('"col"')
    expect(json).not.toContain('gradingScale')
    expect(json).not.toContain(SHARE_TOKEN)

    const empty = { findByShareToken: vi.fn().mockResolvedValue(null) }
    const getPlay = makeGetPlayActivity({
      quizzes: empty,
      matchings: empty,
      trueFalses: empty,
      fillBlanks: empty,
      groupSort: empty,
      anagram: empty,
      flipPairs: empty,
      crossword: empty,
      wordSearch: makeRepo(),
      rankOrder: empty,
      shortAnswer: empty,
      missingLetters: { findByShareToken: async () => null },
      combo: empty,
      imageUrl: () => null,
      shuffle: (items) => [...items],
    })
    const loaded = await getPlay(SHARE_TOKEN)
    expect(loaded).toEqual(direct)
  })
})

describe('checkWordSearch', () => {
  const firstWord = GENERATED.words[0]!
  const firstEnd = wordSearchEndCell(firstWord)

  it('распознаёт слово в прямом и обратном направлении и возвращает matched: false на промах', async () => {
    const check = makeCheckWordSearch({ wordSearch: makeRepo() })

    expect(
      await check(SHARE_TOKEN, {
        version: VERSION,
        startRow: firstWord.row,
        startCol: firstWord.col,
        endRow: firstEnd.row,
        endCol: firstEnd.col,
      }),
    ).toEqual({ matched: true, wordIndex: 0, word: firstWord.word })

    expect(
      await check(SHARE_TOKEN, {
        version: VERSION,
        startRow: firstEnd.row,
        startCol: firstEnd.col,
        endRow: firstWord.row,
        endCol: firstWord.col,
      }),
    ).toEqual({ matched: true, wordIndex: 0, word: firstWord.word })

    expect(
      await check(SHARE_TOKEN, {
        version: VERSION,
        startRow: 0,
        startCol: 0,
        endRow: 0,
        endCol: 0,
      }),
    ).toEqual({ matched: false })
  })

  it('возвращает 409 при конфликте версий и 400 при выходе отрезка за границы сетки', async () => {
    const check = makeCheckWordSearch({ wordSearch: makeRepo() })

    await expect(
      check(SHARE_TOKEN, {
        version: 'stale-version',
        startRow: firstWord.row,
        startCol: firstWord.col,
        endRow: firstEnd.row,
        endCol: firstEnd.col,
      }),
    ).rejects.toMatchObject({ status: 409 })

    await expect(
      check(SHARE_TOKEN, {
        version: VERSION,
        startRow: -1,
        startCol: 0,
        endRow: 0,
        endCol: 0,
      }),
    ).rejects.toMatchObject({ status: 400 })

    await expect(
      check(SHARE_TOKEN, {
        version: VERSION,
        startRow: 0,
        startCol: 0,
        endRow: GENERATED.height,
        endCol: 0,
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})

describe('finishWordSearch', () => {
  const w0 = GENERATED.words[0]!
  const e0 = wordSearchEndCell(w0)
  const w1 = GENERATED.words[1]!
  const e1 = wordSearchEndCell(w1)
  const w2 = GENERATED.words[2]!
  const e2 = wordSearchEndCell(w2)

  it('дедуплицирует одинаковые отрезки, считает процент и оценку через summarizeQuiz и отдаёт review при showAnswers: true', async () => {
    const finish = makeFinishWordSearch({ wordSearch: makeRepo() })

    const res = await finish(SHARE_TOKEN, {
      version: VERSION,
      found: [
        // одно и то же слово в прямом и обратном направлении + повтор
        { startRow: w0.row, startCol: w0.col, endRow: e0.row, endCol: e0.col },
        { startRow: e0.row, startCol: e0.col, endRow: w0.row, endCol: w0.col },
        { startRow: w0.row, startCol: w0.col, endRow: e0.row, endCol: e0.col },
        // второе слово найдено в обратном направлении
        { startRow: e1.row, startCol: e1.col, endRow: w1.row, endCol: w1.col },
        // случайный промах не засчитывается
        { startRow: 0, startCol: 0, endRow: 0, endCol: 0 },
      ],
    })

    expect(res.result).toEqual({
      percent: 66,
      grade: '3',
      correctCount: 2,
      partialCount: 0,
      totalCount: 3,
    })
    expect(res.review).toEqual([
      { word: w0.word, found: true, row: w0.row, col: w0.col, direction: w0.direction },
      { word: w1.word, found: true, row: w1.row, col: w1.col, direction: w1.direction },
      { word: w2.word, found: false, row: w2.row, col: w2.col, direction: w2.direction },
    ])
  })

  it('не возвращает review при showAnswers: false и отдаёт grade: null без шкалы', async () => {
    const finish = makeFinishWordSearch({
      wordSearch: makeRepo({
        findByShareToken: vi.fn().mockResolvedValue({ ...STORED, showAnswers: false, gradingScale: null }),
      }),
    })

    const res = await finish(SHARE_TOKEN, {
      version: VERSION,
      found: [
        { startRow: w0.row, startCol: w0.col, endRow: e0.row, endCol: e0.col },
        { startRow: w1.row, startCol: w1.col, endRow: e1.row, endCol: e1.col },
        { startRow: w2.row, startCol: w2.col, endRow: e2.row, endCol: e2.col },
      ],
    })

    expect(res.result).toEqual({
      percent: 100,
      grade: null,
      correctCount: 3,
      partialCount: 0,
      totalCount: 3,
    })
    expect('review' in res).toBe(false)
  })

  it('возвращает 409 при старой версии и 400 при выходе отрезка за границы сетки', async () => {
    const finish = makeFinishWordSearch({ wordSearch: makeRepo() })

    await expect(finish(SHARE_TOKEN, { version: 'old', found: [] })).rejects.toMatchObject({ status: 409 })
    await expect(
      finish(SHARE_TOKEN, {
        version: VERSION,
        found: [{ startRow: 0, startCol: GENERATED.width, endRow: 0, endCol: 0 }],
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})

it('засчитывает видимое вхождение слова внутри другого слова один раз', async () => {
  const layout = generateWordSearchLayout(['КОТ', 'КОТИК', 'ПЁС'], { allowDiagonals: false }, 42)
  if (!layout.ok) throw new Error('Test word search layout failed')
  const wordSearch = makeRepo({
    findByShareToken: vi.fn().mockResolvedValue({
      ...STORED,
      content: { ...INPUT.content, width: layout.width, height: layout.height, grid: layout.grid, words: layout.words, allowDiagonals: false },
    }),
  })
  const catIndex = layout.words.findIndex(({ word }) => word === 'КОТ')
  const cat = layout.words[catIndex]!
  const kitten = layout.words.find(({ word }) => word === 'КОТИК')!
  const catEnd = wordSearchEndCell(cat)
  const kittenPrefixEnd = wordSearchEndCell({ ...kitten, word: cat.word })
  const prefixBackward = {
    startRow: kittenPrefixEnd.row,
    startCol: kittenPrefixEnd.col,
    endRow: kitten.row,
    endCol: kitten.col,
  }
  expect(await makeCheckWordSearch({ wordSearch })(SHARE_TOKEN, { ...prefixBackward, version: VERSION }))
    .toEqual({ matched: true, wordIndex: catIndex, word: cat.word })
  const result = await makeFinishWordSearch({ wordSearch })(SHARE_TOKEN, {
    version: VERSION,
    found: [prefixBackward, { startRow: cat.row, startCol: cat.col, endRow: catEnd.row, endCol: catEnd.col }],
  })
  expect(result.result.correctCount).toBe(1)
  expect(result.review?.filter(({ found }) => found).map(({ word }) => word)).toEqual(['КОТ'])
})
