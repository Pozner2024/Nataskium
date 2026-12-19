import { MAX_ACTIVITIES_PER_TEACHER } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import {
  type LibraryCreateFillBlanksCopy,
  type LibraryQuizCopyRow,
  type LibraryRepository,
  makeTakeLibraryQuiz,
} from '../src/features/library'
import { AppError } from '../src/shared/errors'

const TEACHER = 'teacher-a'
const NUMBER = 7
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const CONTENT = {
  segments: ['Столица Франции — ', ', а река — ', '.'],
  blanks: ['Париж', 'Сена'],
}

function copyRow(overrides: Partial<LibraryQuizCopyRow> = {}): LibraryQuizCopyRow {
  return {
    type: 'fillblanks',
    title: 'Франция',
    showAnswers: true,
    gradingScale: 'five',
    groupSlug: 'other',
    timerMode: 'limit',
    timeLimitSeconds: 300,
    introTheme: 'nataskium-day',
    questions: CONTENT,
    ...overrides,
  }
}

function setupTake(options: { row?: LibraryQuizCopyRow | null; count?: number } = {}) {
  const library = { findForCopy: vi.fn(async () => (options.row === undefined ? copyRow() : options.row)) } as unknown as LibraryRepository
  const createQuiz = vi.fn(async () => ({ id: 'new-quiz-id' }))
  const createMatching = vi.fn(async () => ({ id: 'new-matching-id' }))
  const createTrueFalse = vi.fn(async () => ({ id: 'new-truefalse-id' }))
  const createFillBlanks: LibraryCreateFillBlanksCopy = vi.fn(async () => ({ id: 'new-fillblanks-id' }))
  const take = makeTakeLibraryQuiz({
    library,
    countQuizzes: async () => options.count ?? 0,
    imageCopier: null,
    createQuiz,
    createMatching,
    createTrueFalse,
    createFillBlanks,
    createGroupSort: async () => ({ id: 'new-groupsort-id' }),
    createAnagram: async () => ({ id: 'new-anagram-id' }),
    createFlipPairs: async () => ({ id: 'new-flippairs-id' }),
    createPuzzle: async () => ({ id: 'new-puzzle-id' }),
    createCrossword: async () => ({ id: 'new-crossword-id' }),
    createWordSearch: async () => ({ id: 'new-wordsearch-id' }),
    createRankOrder: async () => ({ id: 'new-rankorder-id' }),
    createShortAnswer: async () => ({ id: 'new-shortanswer-id' }),
    createMissingLetters: async () => ({ id: 'new-missing-letters-id' }),
    createCombo: async () => ({ id: 'new-combo-id' }),
  })
  return { take, createQuiz, createMatching, createTrueFalse, createFillBlanks }
}

async function statusOf(promise: Promise<unknown>): Promise<number | null> {
  const error = await promise.then(() => null, (e: unknown) => e)
  return error instanceof AppError ? error.status : null
}

describe('takeLibraryQuiz: fillblanks', () => {
  it('копия через createFillBlanks с isPublic: false, сегменты и ответы сохраняются; ответ с type fillblanks', async () => {
    const { take, createQuiz, createMatching, createTrueFalse, createFillBlanks } = setupTake()

    expect(await take(TEACHER, NUMBER)).toEqual({ quizId: 'new-fillblanks-id', type: 'fillblanks' })
    expect(createFillBlanks).toHaveBeenCalledWith(
      TEACHER,
      {
        title: 'Франция',
        showAnswers: true,
        gradingScale: 'five',
        customGradingScale: null,
        group: 'other',
        timer: { mode: 'limit', seconds: 300 },
        introTheme: 'nataskium-day',
        segments: CONTENT.segments,
        blanks: CONTENT.blanks,
      },
      { isPublic: false },
    )
    expect(createQuiz).not.toHaveBeenCalled()
    expect(createMatching).not.toHaveBeenCalled()
    expect(createTrueFalse).not.toHaveBeenCalled()
  })

  it(`лимит общий: при ${MAX_ACTIVITIES_PER_TEACHER} заданиях — 409, копия не создаётся`, async () => {
    const { take, createFillBlanks } = setupTake({ count: MAX_ACTIVITIES_PER_TEACHER })

    expect(await statusOf(take(TEACHER, NUMBER))).toBe(CONFLICT_STATUS)
    expect(createFillBlanks).not.toHaveBeenCalled()
  })

  it('нет публичного задания — 404', async () => {
    const { take, createFillBlanks } = setupTake({ row: null })

    expect(await statusOf(take(TEACHER, NUMBER))).toBe(NOT_FOUND_STATUS)
    expect(createFillBlanks).not.toHaveBeenCalled()
  })

  it('строка, не прошедшая схему, — внутренняя ошибка, а не копия', async () => {
    const { take, createFillBlanks } = setupTake({ row: copyRow({ questions: { segments: ['a', 'b'], blanks: ['x', 'y'] } }) })

    await expect(take(TEACHER, NUMBER)).rejects.toThrow('does not match the fill-blanks schema')
    expect(createFillBlanks).not.toHaveBeenCalled()
  })

  it('неизвестный визуальный стиль в строке — внутренняя ошибка, а не копия со стилем по умолчанию', async () => {
    const { take, createFillBlanks } = setupTake({ row: copyRow({ introTheme: 'neon' }) })

    await expect(take(TEACHER, NUMBER)).rejects.toThrow('does not match the fill-blanks schema')
    expect(createFillBlanks).not.toHaveBeenCalled()
  })
})
