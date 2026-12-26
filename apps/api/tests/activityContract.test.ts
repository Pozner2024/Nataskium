import {
  ACTIVITY_KINDS,
  type ActivityKind,
  libraryThumbnailSchema,
  playActivityResponseSchema,
} from '@nataskium/shared/schemas'
import { generateWordSearchLayout } from '@nataskium/shared/word-search'
import { describe, expect, it, vi } from 'vitest'
import { type LibraryQuizCopyRow, type LibraryRepository, makeTakeLibraryQuiz } from '../src/features/library'
import {
  makeFinishFillBlanks,
  makeFinishMatching,
  makeFinishQuiz,
  makeFinishTrueFalse,
} from '../src/features/play'
import { toActivityThumbnail } from '../src/shared/application'
import { AppError } from '../src/shared/errors'
import { makeGetPlayActivity } from './fakes/playActivity'

const UPDATED_AT = new Date('2026-11-28T10:00:00.000Z')
const VERSION = UPDATED_AT.toISOString()
const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404

const WORD_SEARCH_SAMPLE = generateWordSearchLayout(['Кот', 'Лес', 'Дом'], { allowDiagonals: false }, 1)
if (!WORD_SEARCH_SAMPLE.ok) throw new Error('Test word search layout failed')

const PUZZLE = { imageId: '00000000-0000-4000-8000-000000000001', size: 3 } as const
const PUZZLE_URL = 'https://example.org/picture.jpg'

const TOKENS: Record<ActivityKind, string> = {
  quiz: 'q'.repeat(22),
  matching: 'm'.repeat(22),
  truefalse: 't'.repeat(22),
  fillblanks: 'f'.repeat(22),
  groupsort: 'g'.repeat(22),
  anagram: 'a'.repeat(22),
  flippairs: 'p'.repeat(22),
  crossword: 'c'.repeat(22),
  wordsearch: 'w'.repeat(22),
  rankorder: 'r'.repeat(22),
  shortanswer: 's'.repeat(22),
  missingletters: 'l'.repeat(22),
  puzzle: 'j'.repeat(22),
  combo: 'b'.repeat(22),
}

const HEADS: Record<ActivityKind, unknown[]> = {
  quiz: [{ text: 'Q?', imageId: null, options: [{ text: 'A', isCorrect: true, imageId: null }, { text: 'B', isCorrect: false, imageId: null }] }],
  matching: [{ term: 'кот', definition: 'мяукает' }, { term: 'пёс', definition: 'лает' }],
  truefalse: [{ statement: 'Земля круглая', answer: true }, { statement: 'Солнце холодное', answer: false }],
  fillblanks: ['Столица — ', ', река — ', '.'],
  groupsort: [{ name: 'Фрукты', items: ['Яблоко', 'Груша'] }, { name: 'Овощи', items: ['Морковь', 'Огурец'] }],
  anagram: [{ word: 'Париж', hint: 'Столица Франции' }, { word: 'Сена', hint: 'Река в Париже' }],
  flippairs: [{ text: 'Кот', imageId: null }, { text: 'Пёс', imageId: null }],
  crossword: [{ word: 'Кот', clue: 'Домашний питомец', row: 0, col: 0, direction: 'across' }],
  wordsearch: WORD_SEARCH_SAMPLE.grid.slice(0, 4),
  rankorder: [{ prompt: 'Расставьте планеты от Солнца', startLabel: 'Ближе', endLabel: 'Дальше' }],
  shortanswer: [{ text: 'Столица Франции?', imageId: null, answers: ['Париж'] }],
  missingletters: [
    {
      format: 'words',
      item: { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
    },
  ],
  puzzle: [PUZZLE],
  combo: [
    { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
    { kind: 'shortanswer', question: { text: 'Столица Франции?', imageId: null, answers: ['Париж'] } },
  ],
}

const COPY_QUESTIONS: Record<ActivityKind, unknown> = {
  quiz: HEADS.quiz,
  matching: HEADS.matching,
  truefalse: HEADS.truefalse,
  fillblanks: { segments: ['Столица — ', ', река — ', '.'], blanks: ['Париж', 'Сена'] },
  groupsort: HEADS.groupsort,
  anagram: HEADS.anagram,
  flippairs: HEADS.flippairs,
  crossword: {
    width: 3,
    height: 3,
    words: [
      { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
      { word: 'Ток', clue: 'Электричество', row: 0, col: 2, direction: 'down' },
      { word: 'Сок', clue: 'Напиток', row: 2, col: 0, direction: 'across' },
    ],
  },
  wordsearch: {
    width: WORD_SEARCH_SAMPLE.width,
    height: WORD_SEARCH_SAMPLE.height,
    allowDiagonals: WORD_SEARCH_SAMPLE.allowDiagonals,
    grid: WORD_SEARCH_SAMPLE.grid,
    words: WORD_SEARCH_SAMPLE.words,
  },
  rankorder: {
    prompt: 'Расставьте планеты от Солнца',
    startLabel: 'Ближе',
    endLabel: 'Дальше',
    items: [
      { text: 'Меркурий', imageId: null },
      { text: 'Венера', imageId: null },
      { text: 'Земля', imageId: null },
    ],
  },
  shortanswer: HEADS.shortanswer,
  missingletters: {
    format: 'words',
    answerMode: 'choices',
    items: [
      { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
      { word: 'корова', hint: 'Животное', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
    ],
  },
  puzzle: PUZZLE,
  combo: HEADS.combo,
}

describe('контракт типов заданий (ADR-0017)', () => {
  it.each(ACTIVITY_KINDS)('toActivityThumbnail и libraryThumbnailSchema поддерживают тип %s без утечки ответов', (kind) => {
    const counts: Partial<Record<ActivityKind, number>> = { crossword: 3, wordsearch: 3, rankorder: 3, puzzle: 9 }
    const thumb = toActivityThumbnail(
      { type: kind, head: HEADS[kind], questionCount: counts[kind] ?? 2 },
      (id) => id === PUZZLE.imageId ? PUZZLE_URL : null,
    )
    if (kind === 'puzzle') expect(thumb).toEqual({ type: 'puzzle', imageUrl: PUZZLE_URL })
    expect(thumb).not.toBeNull()
    expect(thumb?.type).toBe(kind)
    expect(libraryThumbnailSchema.safeParse(thumb).success).toBe(true)

    const json = JSON.stringify(thumb)
    expect(json).not.toContain('isCorrect')
    expect(json).not.toContain('"term"')
    expect(json).not.toContain('"answer"')
    expect(json).not.toContain('"blanks"')
  })

  it.each(ACTIVITY_KINDS)('takeLibraryQuiz маршрутизирует тип %s в свой create-метод', async (kind) => {
    const ungraded = kind === 'flippairs' || kind === 'puzzle'
    const row: LibraryQuizCopyRow = {
      type: kind,
      title: 'Тест',
      showAnswers: !ungraded,
      gradingScale: ungraded ? null : 'five',
      groupSlug: 'other',
      timerMode: 'none',
      timeLimitSeconds: null,
      introTheme: 'nataskium-night',
      questions: COPY_QUESTIONS[kind],
    }
    const take = makeTakeLibraryQuiz({
      library: { findForCopy: vi.fn(async () => row) } as unknown as LibraryRepository,
      countQuizzes: async () => 0,
      imageCopier: kind === 'puzzle' ? {
        copyFile: vi.fn(),
        createRow: vi.fn(async () => true),
        deleteRows: vi.fn(),
        removeFiles: vi.fn(),
      } : null,
      createPuzzle: vi.fn(async () => ({ id: 'id-puzzle' })),
      createQuiz: vi.fn(async () => ({ id: 'id-quiz' })),
      createMatching: vi.fn(async () => ({ id: 'id-matching' })),
      createTrueFalse: vi.fn(async () => ({ id: 'id-truefalse' })),
      createFillBlanks: vi.fn(async () => ({ id: 'id-fillblanks' })),
      createGroupSort: vi.fn(async () => ({ id: 'id-groupsort' })),
      createAnagram: vi.fn(async () => ({ id: 'id-anagram' })),
      createFlipPairs: vi.fn(async () => ({ id: 'id-flippairs' })),
      createCrossword: vi.fn(async () => ({ id: 'id-crossword' })),
      createWordSearch: vi.fn(async () => ({ id: 'id-wordsearch' })),
      createRankOrder: vi.fn(async () => ({ id: 'id-rankorder' })),
      createShortAnswer: vi.fn(async () => ({ id: 'id-shortanswer' })),
      createMissingLetters: vi.fn(async () => ({ id: 'id-missingletters' })),
      createCombo: vi.fn(async () => ({ id: 'id-combo' })),
    })

    const res = await take('teacher-1', 1)
    expect(res).toEqual({ quizId: `id-${kind}`, type: kind })
  })

  it.each(ACTIVITY_KINDS)('getPlayActivity отдаёт валидный playActivityResponseSchema без ответов для %s', async (kind) => {
    const quizzes = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.quiz
          ? {
              title: 'Q',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              questions: COPY_QUESTIONS.quiz as never,
            }
          : null,
      ),
    }
    const matchings = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.matching
          ? {
              title: 'M',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              pairs: HEADS.matching as never,
            }
          : null,
      ),
    }
    const trueFalses = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.truefalse
          ? {
              title: 'TF',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              items: HEADS.truefalse as never,
            }
          : null,
      ),
    }
    const fillBlanks = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.fillblanks
          ? {
              title: 'FB',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              segments: ['Столица — ', ', река — ', '.'],
              blanks: ['Париж', 'Сена'],
            }
          : null,
      ),
    }

    const groupSort = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.groupsort
          ? {
              title: 'GS',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              groups: HEADS.groupsort as never,
            }
          : null,
      ),
    }

    const anagram = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.anagram
          ? {
              title: 'AN',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              items: HEADS.anagram as never,
            }
          : null,
      ),
    }

    const flipPairs = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.flippairs
          ? {
              title: 'FP',
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              cards: HEADS.flippairs as never,
            }
          : null,
      ),
    }

    const crossword = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.crossword
          ? {
              title: 'CW',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              content: COPY_QUESTIONS.crossword as never,
            }
          : null,
      ),
    }

    const wordSearch = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.wordsearch
          ? {
              title: 'WS',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              content: COPY_QUESTIONS.wordsearch as never,
            }
          : null,
      ),
    }
    const rankOrder = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.rankorder
          ? {
              title: 'RO',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              prompt: 'Расставьте планеты от Солнца',
              startLabel: 'Ближе',
              endLabel: 'Дальше',
              items: [
                { text: 'Меркурий', imageId: null },
                { text: 'Венера', imageId: null },
                { text: 'Земля', imageId: null },
              ],
            }
          : null,
      ),
    }
    const shortAnswer = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.shortanswer
          ? {
              title: 'SA',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              questions: [{ text: 'Столица Франции?', imageId: null, answers: ['Париж'] }],
            }
          : null,
      ),
    }
    const missingLetters = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.missingletters
          ? {
              title: 'Missing Letters',
              showAnswers: true,
              shuffleQuestions: false,
              gradingScale: null,
              customGradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              content: {
                format: 'words' as const,
                answerMode: 'choices' as const,
                items: [
                  { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
                  { word: 'корова', hint: 'Животное', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
                ],
              },
            }
          : null,
      ),
    }
    const combo = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.combo
          ? {
              title: 'Combo',
              showAnswers: true,
              gradingScale: null,
              customGradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              blocks: [
                { kind: 'truefalse' as const, item: { statement: 'Земля круглая', answer: true } },
                { kind: 'shortanswer' as const, question: { text: 'Столица Франции?', imageId: null, answers: ['Париж'] } },
              ],
            }
          : null,
      ),
    }

    const get = makeGetPlayActivity({
      quizzes,
      matchings,
      trueFalses,
      fillBlanks,
      groupSort,
      anagram,
      flipPairs,
      crossword,
      wordSearch,
      rankOrder,
      shortAnswer,
      missingLetters,
      combo,
      puzzle: {
        findByShareToken: async (token) => token === TOKENS.puzzle ? {
          title: 'Пазл',
          timer: { mode: 'none' },
          introTheme: 'nataskium-night',
          updatedAt: UPDATED_AT,
          content: PUZZLE,
        } : null,
      },
      imageUrl: (id) => id === PUZZLE.imageId ? PUZZLE_URL : null,
      shuffle: (items) => [...items],
    })

    const res = await get(TOKENS[kind])
    expect(res.type).toBe(kind)
    if (kind === 'puzzle') {
      expect(res).toMatchObject({ size: PUZZLE.size, imageUrl: PUZZLE_URL })
      expect(res).not.toHaveProperty('imageId')
      expect(res).not.toHaveProperty('content')
    }
    expect(playActivityResponseSchema.safeParse(res).success).toBe(true)

    const json = JSON.stringify(res)
    expect(json).not.toContain('isCorrect')
    expect(json).not.toContain('"answer"')
    expect(json).not.toContain('"blanks"')
  })

  it('finish-эндпоинты каждого типа дают 400 на неверную длину answers и одинаковый 404 на неизвестный токен', async () => {
    const missingToken = 'x'.repeat(22)
    const quizSource = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.quiz
          ? {
              title: 'Q',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              questions: COPY_QUESTIONS.quiz as never,
            }
          : null,
      ),
    }
    const matchingSource = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.matching
          ? {
              title: 'M',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              pairs: HEADS.matching as never,
            }
          : null,
      ),
    }
    const tfSource = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.truefalse
          ? {
              title: 'TF',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              items: HEADS.truefalse as never,
            }
          : null,
      ),
    }
    const fbSource = {
      findByShareToken: vi.fn(async (t: string) =>
        t === TOKENS.fillblanks
          ? {
              title: 'FB',
              showAnswers: true,
              gradingScale: null,
              timer: { mode: 'none' as const },
              introTheme: 'nataskium-night' as const,
              updatedAt: UPDATED_AT,
              segments: ['Столица — ', ', река — ', '.'],
              blanks: ['Париж', 'Сена'],
            }
          : null,
      ),
    }

    const calls = [
      () => makeFinishQuiz({ quizzes: quizSource })(TOKENS.quiz, { version: VERSION, answers: [] }),
      () => makeFinishMatching({ matchings: matchingSource })(TOKENS.matching, { version: VERSION, answers: [] }),
      () => makeFinishTrueFalse({ trueFalses: tfSource })(TOKENS.truefalse, { version: VERSION, answers: [] }),
      () => makeFinishFillBlanks({ fillBlanks: fbSource })(TOKENS.fillblanks, { version: VERSION, answers: [] }),
    ]

    for (const call of calls) {
      const error = await call().then(() => null, (e: unknown) => e)
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).status).toBe(BAD_REQUEST_STATUS)
    }

    const missingCalls = [
      () => makeFinishQuiz({ quizzes: quizSource })(missingToken, { version: VERSION, answers: [] }),
      () => makeFinishMatching({ matchings: matchingSource })(missingToken, { version: VERSION, answers: [] }),
      () => makeFinishTrueFalse({ trueFalses: tfSource })(missingToken, { version: VERSION, answers: [] }),
      () => makeFinishFillBlanks({ fillBlanks: fbSource })(missingToken, { version: VERSION, answers: [] }),
    ]

    const messages = new Set<string>()
    for (const call of missingCalls) {
      const error = await call().then(() => null, (e: unknown) => e)
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).status).toBe(NOT_FOUND_STATUS)
      messages.add((error as AppError).message)
    }
    expect(messages.size).toBe(1)
  })
})
