import { COMBO_ACTIVITY, MAX_QUIZZES_PER_TEACHER, type ComboInput } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { parseActivityOutput } from '../src/features/ai/application/parseActivityOutput'
import {
  makeCreateCombo,
  makeDeleteCombo,
  makeGetCombo,
  makeUpdateCombo,
  type ComboImageLinks,
  type ComboRepository,
  type StoredCombo,
} from '../src/features/combo'
import { makeCheckCombo, makeFinishCombo, makeGetPlayActivity, type PlayableCombo } from '../src/features/play'
import { AppError } from '../src/shared/errors'

const TOKEN = 'b'.repeat(22)
const UPDATED_AT = new Date('2026-12-07T20:00:00.000Z')
const VERSION = UPDATED_AT.toISOString()

function makePlayable(overrides: Partial<PlayableCombo> = {}): PlayableCombo {
  return {
    title: 'Комбинированный тест',
    showAnswers: true,
    gradingScale: 'custom',
    customGradingScale: [
      { minPercent: 75, label: 'Отлично' },
      { minPercent: 50, label: 'Зачёт' },
      { minPercent: 0, label: 'Незачёт' },
    ],
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    updatedAt: UPDATED_AT,
    blocks: [
      {
        kind: 'quiz',
        question: {
          text: 'Столица Франции?',
          imageId: null,
          options: [
            { text: 'Париж', isCorrect: true, imageId: null },
            { text: 'Рим', isCorrect: false, imageId: null },
          ],
        },
      },
      { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
      { kind: 'shortanswer', question: { text: 'Сладкий продукт?', imageId: null, answers: ['сахар', 'сахароза'] } },
      { kind: 'anagram', item: { word: 'Париж', hint: 'Столица Франции' } },
    ],
    ...overrides,
  }
}

async function errorOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
    return null
  } catch (error) {
    return error
  }
}

describe('play combo use-cases', () => {
  it('одинаково проверяет значимые символы коротких ответов в игре и в итогах', async () => {
    const combo = {
      findByShareToken: vi.fn(async () => makePlayable({
        blocks: [
          { kind: 'shortanswer', question: { text: 'Результат?', imageId: null, answers: ['5'] } },
          { kind: 'shortanswer', question: { text: 'Язык?', imageId: null, answers: ['C++'] } },
        ],
      })),
    }
    const check = makeCheckCombo({ combo })
    const finish = makeFinishCombo({ combo })
    const answers = [
      { kind: 'shortanswer', answer: '(-5)' },
      { kind: 'shortanswer', answer: 'C' },
    ] as const

    for (const [blockIndex, answer] of answers.entries()) {
      expect(await check(TOKEN, { version: VERSION, blockIndex, answer })).toMatchObject({ correct: false })
    }
    const { result } = await finish(TOKEN, { version: VERSION, answers: [...answers] })
    expect(result.correctCount).toBe(0)
  })

  it('checkCombo: проверяет все 4 типа блоков, допускает опечатку в shortanswer и 404 при showAnswers = false', async () => {
    const check = makeCheckCombo({
      combo: { findByShareToken: vi.fn(async () => makePlayable()) },
    })

    expect(await check(TOKEN, { version: VERSION, blockIndex: 0, answer: { kind: 'quiz', selected: [0] } })).toEqual({
      kind: 'quiz',
      correct: [0],
    })
    expect(await check(TOKEN, { version: VERSION, blockIndex: 1, answer: { kind: 'truefalse', answer: true } })).toEqual({
      kind: 'truefalse',
      correct: true,
    })
    expect(
      await check(TOKEN, { version: VERSION, blockIndex: 2, answer: { kind: 'shortanswer', answer: 'сехар' } }),
    ).toEqual({
      kind: 'shortanswer',
      correct: true,
      correctAnswer: 'сахар',
    })
    expect(await check(TOKEN, { version: VERSION, blockIndex: 3, answer: { kind: 'anagram', word: 'париж' } })).toEqual({
      kind: 'anagram',
      correct: true,
      rightWord: 'Париж',
    })

    const checkHidden = makeCheckCombo({
      combo: { findByShareToken: vi.fn(async () => makePlayable({ showAnswers: false })) },
    })
    const hiddenErr = await errorOf(
      checkHidden(TOKEN, { version: VERSION, blockIndex: 1, answer: { kind: 'truefalse', answer: true } }),
    )
    expect(hiddenErr).toBeInstanceOf(AppError)
    expect((hiddenErr as AppError).status).toBe(404)
  })

  it('finishCombo: оценивает все 4 типа и применяет собственную шкалу; review только при showAnswers = true', async () => {
    const finishShown = makeFinishCombo({
      combo: { findByShareToken: vi.fn(async () => makePlayable({ showAnswers: true })) },
    })
    const resShown = await finishShown(TOKEN, {
      version: VERSION,
      answers: [
        { kind: 'quiz', selected: [0] },
        { kind: 'truefalse', answer: false },
        { kind: 'shortanswer', answer: 'сахара' },
        { kind: 'anagram', word: 'Париж' },
      ],
    })
    expect(resShown.result.correctCount).toBe(3)
    expect(resShown.result.totalCount).toBe(4)
    expect(resShown.result.percent).toBe(75)
    expect(resShown.result.grade).toBe('Отлично')
    expect(resShown.review).toHaveLength(4)

    const finishHidden = makeFinishCombo({
      combo: { findByShareToken: vi.fn(async () => makePlayable({ showAnswers: false, gradingScale: null, customGradingScale: null })) },
    })
    const resHidden = await finishHidden(TOKEN, {
      version: VERSION,
      answers: [null, { kind: 'truefalse', answer: true }, null, null],
    })
    expect(resHidden.result.percent).toBe(25)
    expect(resHidden.result.grade).toBeNull()
    expect(resHidden.review).toBeUndefined()
  })

  it('checkCombo и finishCombo возвращают 400 при несовпадении kind/длины и 409 при устаревшей version', async () => {
    const check = makeCheckCombo({
      combo: { findByShareToken: vi.fn(async () => makePlayable()) },
    })
    const finish = makeFinishCombo({
      combo: { findByShareToken: vi.fn(async () => makePlayable()) },
    })

    const mismatchErr = await errorOf(
      check(TOKEN, { version: VERSION, blockIndex: 0, answer: { kind: 'truefalse', answer: true } }),
    )
    expect((mismatchErr as AppError).status).toBe(400)

    const outOfRangeErr = await errorOf(
      check(TOKEN, { version: VERSION, blockIndex: 10, answer: { kind: 'truefalse', answer: true } }),
    )
    expect((outOfRangeErr as AppError).status).toBe(400)

    const staleCheckErr = await errorOf(
      check(TOKEN, { version: '2026-01-01T00:00:00.000Z', blockIndex: 0, answer: { kind: 'quiz', selected: [0] } }),
    )
    expect((staleCheckErr as AppError).status).toBe(409)

    const wrongLenErr = await errorOf(
      finish(TOKEN, { version: VERSION, answers: [{ kind: 'quiz', selected: [0] }] }),
    )
    expect((wrongLenErr as AppError).status).toBe(400)

    const staleFinishErr = await errorOf(
      finish(TOKEN, {
        version: '2026-01-01T00:00:00.000Z',
        answers: [null, null, null, null],
      }),
    )
    expect((staleFinishErr as AppError).status).toBe(409)
  })

  it('getPlayActivity (combo): не отдаёт правильные ответы и imageId', async () => {
    const emptySource = { findByShareToken: vi.fn(async () => null) }
    const getPlay = makeGetPlayActivity({
      quizzes: emptySource,
      matchings: emptySource,
      trueFalses: emptySource,
      fillBlanks: emptySource,
      groupSort: emptySource,
      anagram: emptySource,
      flipPairs: emptySource,
      crossword: emptySource,
      wordSearch: emptySource,
      rankOrder: emptySource,
      shortAnswer: emptySource,
      missingLetters: emptySource,
      combo: { findByShareToken: vi.fn(async () => makePlayable()) },
      imageUrl: () => null,
      shuffle: <T>(items: readonly T[]) => [...items],
    })
    const res = await getPlay(TOKEN)
    expect(res.type).toBe(COMBO_ACTIVITY)
    const serialized = JSON.stringify(res)
    expect(serialized).not.toContain('isCorrect')
    expect(serialized).not.toContain('"answer"')
    expect(serialized).not.toContain('"answers"')
    expect(serialized).not.toContain('"word"')
    expect(serialized).not.toContain('"imageId"')
  })
})

describe('combo CRUD use-cases', () => {
  const VALID_INPUT: ComboInput = {
    title: 'Комбинированный тест',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: 'other',
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    blocks: makePlayable().blocks,
  }

  function makeRepo(overrides: Partial<ComboRepository> = {}): ComboRepository {
    const stored: StoredCombo = {
      ...VALID_INPUT,
      id: 'combo-1',
      shareToken: TOKEN,
      joinCode: '1234',
      createdAt: UPDATED_AT,
      updatedAt: UPDATED_AT,
    }
    return {
      countByTeacher: vi.fn(async () => 0),
      groupExists: vi.fn(async () => true),
      findOwned: vi.fn(async () => stored),
      create: vi.fn(async () => stored),
      updateOwned: vi.fn(async () => stored),
      softDeleteOwned: vi.fn(async () => true),
      findByShareToken: vi.fn(async () => stored),
      ...overrides,
    }
  }

  function makeImages(): ComboImageLinks {
    return {
      attach: vi.fn(async (_q, _t, ids) => ids.length),
      detachMissing: vi.fn(async () => []),
    }
  }

  it('createCombo: 409 при лимите и 400 при неизвестной группе', async () => {
    const images = makeImages()
    const limitRepo = makeRepo({ countByTeacher: vi.fn(async () => MAX_QUIZZES_PER_TEACHER) })
    const createLimited = makeCreateCombo({
      combo: limitRepo,
      transaction: (work) => work({ combo: limitRepo, images }),
      imageFiles: null,
    })
    expect(((await errorOf(createLimited('t1', VALID_INPUT))) as AppError).status).toBe(409)

    const badGroupRepo = makeRepo({ groupExists: vi.fn(async () => false) })
    const createBadGroup = makeCreateCombo({
      combo: badGroupRepo,
      transaction: (work) => work({ combo: badGroupRepo, images }),
      imageFiles: null,
    })
    expect(((await errorOf(createBadGroup('t1', VALID_INPUT))) as AppError).status).toBe(400)
  })

  it('getCombo / updateCombo / deleteCombo: 404 для чужого учителя', async () => {
    const images = makeImages()
    const repo = makeRepo({
      findOwned: vi.fn(async () => null),
      updateOwned: vi.fn(async () => null),
      softDeleteOwned: vi.fn(async () => false),
    })

    const get = makeGetCombo({ combo: repo })
    expect(((await errorOf(get('combo-1', 'other-teacher'))) as AppError).status).toBe(404)

    const update = makeUpdateCombo({
      combo: repo,
      transaction: (work) => work({ combo: repo, images }),
      imageFiles: null,
    })
    expect(((await errorOf(update('combo-1', 'other-teacher', VALID_INPUT))) as AppError).status).toBe(404)

    const del = makeDeleteCombo({
      transaction: (work) => work({ combo: repo, images }),
      imageFiles: null,
    })
    expect(((await errorOf(del('combo-1', 'other-teacher'))) as AppError).status).toBe(404)
  })
})

describe('AI parseActivityOutput (combo)', () => {
  it('отфильтровывает неразрешённые blockKinds и ограничивает count', () => {
    const raw = JSON.stringify({
      title: 'Микс',
      blocks: [
        { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
        { kind: 'anagram', item: { word: 'Париж', hint: 'Столица' } },
        { kind: 'shortanswer', question: { text: 'Сладкий продукт?', answers: ['сахар'] } },
      ],
    })
    const parsed = parseActivityOutput(raw, {
      kind: COMBO_ACTIVITY,
      prompt: 'Факты',
      ageRange: '12-14',
      language: 'ru',
      count: 2,
      blockKinds: ['truefalse', 'shortanswer'],
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok || parsed.data.kind !== COMBO_ACTIVITY) return
    expect(parsed.data.blocks.map((block) => block.kind)).toEqual(['truefalse', 'shortanswer'])
  })

  it('сбрасывает произвольные imageId из ответа LLM в null', () => {
    const fakeUuid = '11111111-1111-4111-8111-111111111111'
    const raw = JSON.stringify({
      title: 'Микс',
      blocks: [
        {
          kind: 'quiz',
          question: {
            text: 'Столица Франции?',
            imageId: fakeUuid,
            options: [
              { text: 'Париж', isCorrect: true, imageId: fakeUuid },
              { text: 'Рим', isCorrect: false, imageId: null },
            ],
          },
        },
        { kind: 'shortanswer', question: { text: 'Сладкий продукт?', imageId: fakeUuid, answers: ['сахар'] } },
      ],
    })
    const parsed = parseActivityOutput(raw, {
      kind: COMBO_ACTIVITY,
      prompt: 'Факты',
      ageRange: '12-14',
      language: 'ru',
      count: 2,
      blockKinds: ['quiz', 'shortanswer'],
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok || parsed.data.kind !== COMBO_ACTIVITY) return
    const [quizBlock, shortBlock] = parsed.data.blocks
    expect(quizBlock?.kind === 'quiz' && quizBlock.question.imageId).toBeNull()
    expect(quizBlock?.kind === 'quiz' && quizBlock.question.options.every((o) => o.imageId === null)).toBe(true)
    expect(shortBlock?.kind === 'shortanswer' && shortBlock.question.imageId).toBeNull()
  })
})
