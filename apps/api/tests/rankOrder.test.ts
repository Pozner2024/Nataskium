import {
  RANK_ORDER_ACTIVITY,
  playRankOrderCheckInputSchema,
  playRankOrderFinishInputSchema,
  rankOrderCorrectPositions,
  rankOrderInputSchema,
  type RankOrderInput,
} from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { buildActivityPrompt } from '../src/features/ai/application/buildActivityPrompt'
import { parseActivityOutput } from '../src/features/ai/application/parseActivityOutput'
import {
  type LibraryQuizCopyRow,
  type LibraryRepository,
  makeTakeLibraryQuiz,
} from '../src/features/library'
import { makeCheckRankOrder, makeFinishRankOrder } from '../src/features/play'
import {
  makeCreateRankOrder,
  makeDeleteRankOrder,
  makeUpdateRankOrder,
  type RankOrderWriteDeps,
  type StoredRankOrder,
} from '../src/features/rankOrder'
import { toActivityThumbnail, type ActivityImageCopier } from '../src/shared/application'
import { AppError, ExternalServiceError } from '../src/shared/errors'
import { makeGetPlayActivity } from './fakes/playActivity'

const TEACHER_ID = '00000000-0000-4000-8000-000000000001'
const QUIZ_ID = '00000000-0000-4000-8000-000000000099'
const IMAGE_A = '11111111-1111-4111-8111-111111111111'
const IMAGE_B = '22222222-2222-4222-8222-222222222222'
const SHARE_TOKEN = 'r'.repeat(22)
const UPDATED_AT = new Date('2026-12-05T12:00:00.000Z')

const VALID_INPUT: RankOrderInput = {
  title: 'Планеты от Солнца',
  showAnswers: true,
  gradingScale: null,
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  prompt: 'Расставьте планеты от ближайшей к Солнцу',
  startLabel: 'Ближе',
  endLabel: 'Дальше',
  items: [
    { text: 'Меркурий', imageId: IMAGE_A },
    { text: 'Венера', imageId: null },
    { text: 'Земля', imageId: IMAGE_B },
  ],
}

const STORED: StoredRankOrder = {
  id: QUIZ_ID,
  shareToken: SHARE_TOKEN,
  joinCode: '1234',
  ...VALID_INPUT,
  createdAt: UPDATED_AT,
  updatedAt: UPDATED_AT,
}

function makeDeps(): RankOrderWriteDeps {
  const rankOrder = {
    countByTeacher: vi.fn().mockResolvedValue(0),
    groupExists: vi.fn().mockResolvedValue(true),
    findOwned: vi.fn().mockResolvedValue(STORED),
    findByShareToken: vi.fn().mockResolvedValue(STORED),
    create: vi.fn().mockResolvedValue(STORED),
    updateOwned: vi.fn().mockResolvedValue(STORED),
    softDeleteOwned: vi.fn().mockResolvedValue(true),
  }
  const images = {
    attach: vi.fn().mockImplementation(async (_quizId: string, _teacherId: string, ids: string[]) => ids.length),
    detachMissing: vi.fn().mockResolvedValue([]),
  }
  return {
    rankOrder,
    transaction: async (work) => work({ rankOrder, images }),
    imageFiles: {
      removeFiles: vi.fn().mockResolvedValue(undefined),
      deleteDetached: vi.fn().mockResolvedValue(undefined),
    },
  }
}

describe('rankOrderInputSchema', () => {
  it('принимает валидное задание с опциональными картинками и метками', () => {
    expect(rankOrderInputSchema.safeParse(VALID_INPUT).success).toBe(true)
  })

  it('отклоняет дубликаты текста карточек без учёта регистра и пробелов', () => {
    const res = rankOrderInputSchema.safeParse({
      ...VALID_INPUT,
      items: [
        { text: 'Меркурий', imageId: null },
        { text: '  меркурий ', imageId: null },
        { text: 'Земля', imageId: null },
      ],
    })
    expect(res.success).toBe(false)
  })

  it('отклоняет дубликаты imageId на разных карточках', () => {
    const res = rankOrderInputSchema.safeParse({
      ...VALID_INPUT,
      items: [
        { text: 'Меркурий', imageId: IMAGE_A },
        { text: 'Венера', imageId: IMAGE_A },
        { text: 'Земля', imageId: null },
      ],
    })
    expect(res.success).toBe(false)
  })

  it('отклоняет меньше 3 карточек и принимает showAnswers, стандартную и свою шкалу', () => {
    expect(
      rankOrderInputSchema.safeParse({
        ...VALID_INPUT,
        items: [
          { text: 'Меркурий', imageId: null },
          { text: 'Венера', imageId: null },
        ],
      }).success,
    ).toBe(false)
    expect(rankOrderInputSchema.safeParse({ ...VALID_INPUT, showAnswers: false }).success).toBe(true)
    expect(rankOrderInputSchema.safeParse({ ...VALID_INPUT, gradingScale: 'five' }).success).toBe(true)
    expect(
      rankOrderInputSchema.safeParse({
        ...VALID_INPUT,
        gradingScale: 'custom',
        customGradingScale: [
          { minPercent: 80, label: 'Отлично' },
          { minPercent: 0, label: 'Попробуй ещё' },
        ],
      }).success,
    ).toBe(true)
    expect(
      rankOrderInputSchema.safeParse({ ...VALID_INPUT, gradingScale: 'custom', customGradingScale: null }).success,
    ).toBe(false)
  })

  it('rankOrderCorrectPositions сравнивает позиции без учёта регистра и лишних пробелов', () => {
    expect(
      rankOrderCorrectPositions(['Меркурий', 'Венера', 'Земля'], ['  меркурий ', 'Земля', 'Венера']),
    ).toEqual([true, false, false])
  })
})

describe('rankOrder CRUD и привязка QuizImage', () => {
  it('createRankOrder привязывает imageId в транзакции и возвращает 400 на чужую картинку', async () => {
    const deps = makeDeps()
    const create = makeCreateRankOrder(deps)
    await expect(create(TEACHER_ID, VALID_INPUT)).resolves.toEqual(STORED)

    const badDeps = makeDeps()
    badDeps.transaction = async (work) =>
      work({
        rankOrder: badDeps.rankOrder,
        images: { attach: vi.fn().mockResolvedValue(0), detachMissing: vi.fn().mockResolvedValue([]) },
      })
    const createWithBadImage = makeCreateRankOrder(badDeps)
    await expect(createWithBadImage(TEACHER_ID, VALID_INPUT)).rejects.toMatchObject({ status: 400 })
  })

  it('updateRankOrder и deleteRankOrder обновляют и мягко удаляют задание', async () => {
    const deps = makeDeps()
    const update = makeUpdateRankOrder(deps)
    await update(TEACHER_ID, QUIZ_ID, VALID_INPUT)
    expect(deps.rankOrder.updateOwned).toHaveBeenCalledTimes(1)

    const remove = makeDeleteRankOrder(deps)
    await remove(TEACHER_ID, QUIZ_ID)
    expect(deps.rankOrder.softDeleteOwned).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID)
  })
})

describe('play rankorder: getPlayActivity и checkRankOrder', () => {
  it('getPlayActivity отдаёт перемешанные карточки (не в исходном порядке) и без imageId/shareToken', async () => {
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
      wordSearch: empty,
      rankOrder: makeDeps().rankOrder,
      shortAnswer: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      missingLetters: { findByShareToken: async () => null },
      combo: { findByShareToken: vi.fn().mockResolvedValue(null) } as never,
      imageUrl: (id) => `https://cdn.example.com/${id}.webp`,
      // Даже если shuffle вернул исходный порядок, toPlayRankOrderResponse гарантирует сдвиг
      shuffle: (items) => [...items],
    })

    const result = await getPlay(SHARE_TOKEN)
    expect(result.type).toBe('rankorder')
    if (result.type !== 'rankorder') return

    expect(result.items).toHaveLength(3)
    expect(result.showAnswers).toBe(true)
    expect(result.isGraded).toBe(false)
    expect(result.items.map((i) => i.text)).not.toEqual(['Меркурий', 'Венера', 'Земля'])
    expect(result.items.find((i) => i.text === 'Меркурий')?.imageUrl).toBe(`https://cdn.example.com/${IMAGE_A}.webp`)
    expect('shareToken' in result).toBe(false)
    expect('gradingScale' in result).toBe(false)
    expect('customGradingScale' in result).toBe(false)
    expect('imageId' in result.items[0]!).toBe(false)
  })

  it('checkRankOrder работает в практике, но отвечает 404 при оценивании или showAnswers: false', async () => {
    const check = makeCheckRankOrder({ rankOrder: makeDeps().rankOrder })
    const version = UPDATED_AT.toISOString()

    expect(
      await check(SHARE_TOKEN, { version, order: ['Меркурий', 'Земля', 'Венера'] }),
    ).toEqual({ correctPositions: [true, false, false], allCorrect: false })

    expect(
      await check(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Земля'] }),
    ).toEqual({ correctPositions: [true, true, true], allCorrect: true })

    await expect(
      check(SHARE_TOKEN, { version: '2020-01-01T00:00:00.000Z', order: ['Меркурий', 'Венера', 'Земля'] }),
    ).rejects.toMatchObject({ status: 409 })

    await expect(
      check(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Марс'] }),
    ).rejects.toMatchObject({ status: 400 })

    expect(playRankOrderCheckInputSchema.safeParse({ version, order: ['Меркурий', 'Венера'] }).success).toBe(false)

    // Гейт: при оценивании или скрытых ответах check возвращает 404
    const gradedCheck = makeCheckRankOrder({
      rankOrder: { findByShareToken: vi.fn().mockResolvedValue({ ...STORED, gradingScale: 'five' }) },
    })
    await expect(
      gradedCheck(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Земля'] }),
    ).rejects.toMatchObject({ status: 404 })

    const hiddenCheck = makeCheckRankOrder({
      rankOrder: { findByShareToken: vi.fn().mockResolvedValue({ ...STORED, showAnswers: false }) },
    })
    await expect(
      hiddenCheck(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Земля'] }),
    ).rejects.toMatchObject({ status: 404 })
  })

  it('finishRankOrder считает процент, стандартную и свою шкалу, прячет review при showAnswers: false и валидирует ввод', async () => {
    const version = UPDATED_AT.toISOString()

    // Стандартная шкала + showAnswers: true -> есть grade и review
    const finishGraded = makeFinishRankOrder({
      rankOrder: { findByShareToken: vi.fn().mockResolvedValue({ ...STORED, showAnswers: true, gradingScale: 'five' }) },
    })
    const allRight = await finishGraded(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Земля'] })
    expect(allRight.result).toMatchObject({ percent: 100, grade: '5', correctCount: 3, totalCount: 3 })
    expect(allRight.review).toEqual({
      correctPositions: [true, true, true],
      correctOrder: ['Меркурий', 'Венера', 'Земля'],
    })

    const partial = await finishGraded(SHARE_TOKEN, { version, order: ['Меркурий', 'Земля', 'Венера'] })
    expect(partial.result).toMatchObject({ percent: 33, correctCount: 1, totalCount: 3 })
    expect(partial.review).toEqual({
      correctPositions: [true, false, false],
      correctOrder: ['Меркурий', 'Венера', 'Земля'],
    })

    const noneRight = await finishGraded(SHARE_TOKEN, { version, order: ['Венера', 'Земля', 'Меркурий'] })
    expect(noneRight.result).toMatchObject({ percent: 0, correctCount: 0, totalCount: 3 })

    // Своя шкала + showAnswers: false -> есть custom grade, нет review
    const finishCustomHidden = makeFinishRankOrder({
      rankOrder: {
        findByShareToken: vi.fn().mockResolvedValue({
          ...STORED,
          showAnswers: false,
          gradingScale: 'custom',
          customGradingScale: [
            { minPercent: 90, label: 'Супер' },
            { minPercent: 0, label: 'Ещё раз' },
          ],
        }),
      },
    })
    const customRes = await finishCustomHidden(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Земля'] })
    expect(customRes.result).toMatchObject({ percent: 100, grade: 'Супер', correctCount: 3, totalCount: 3 })
    expect(customRes.review).toBeUndefined()

    // Без оценки + showAnswers: false -> процент есть, grade: null, review: undefined
    const finishUngradedHidden = makeFinishRankOrder({
      rankOrder: { findByShareToken: vi.fn().mockResolvedValue({ ...STORED, showAnswers: false, gradingScale: null }) },
    })
    const ungradedRes = await finishUngradedHidden(SHARE_TOKEN, { version, order: ['Меркурий', 'Земля', 'Венера'] })
    expect(ungradedRes.result).toMatchObject({ percent: 33, grade: null, correctCount: 1, totalCount: 3 })
    expect(ungradedRes.review).toBeUndefined()

    // Точное попадание на границу порога (5 карточек, 3/5 = 60%)
    const finishThreshold = makeFinishRankOrder({
      rankOrder: {
        findByShareToken: vi.fn().mockResolvedValue({
          ...STORED,
          showAnswers: true,
          gradingScale: 'custom',
          customGradingScale: [
            { minPercent: 60, label: 'Зачёт' },
            { minPercent: 0, label: 'Незачёт' },
          ],
          items: [
            { text: '1', imageId: null },
            { text: '2', imageId: null },
            { text: '3', imageId: null },
            { text: '4', imageId: null },
            { text: '5', imageId: null },
          ],
        }),
      },
    })
    const exactBoundary = await finishThreshold(SHARE_TOKEN, { version, order: ['1', '2', '3', '5', '4'] })
    expect(exactBoundary.result).toMatchObject({ percent: 60, grade: 'Зачёт', correctCount: 3, totalCount: 5 })
    const belowBoundary = await finishThreshold(SHARE_TOKEN, { version, order: ['1', '2', '4', '5', '3'] })
    expect(belowBoundary.result).toMatchObject({ percent: 40, grade: 'Незачёт', correctCount: 2, totalCount: 5 })

    // 409 при старой версии и 400 на чужой или дублированный набор
    await expect(
      finishGraded(SHARE_TOKEN, { version: '2020-01-01T00:00:00.000Z', order: ['Меркурий', 'Венера', 'Земля'] }),
    ).rejects.toMatchObject({ status: 409 })
    await expect(
      finishGraded(SHARE_TOKEN, { version, order: ['Меркурий', 'Венера', 'Марс'] }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(
      finishGraded(SHARE_TOKEN, { version, order: ['Меркурий', 'Меркурий', 'Земля'] }),
    ).rejects.toMatchObject({ status: 400 })
    expect(playRankOrderFinishInputSchema.safeParse({ version, order: ['Меркурий', 'Венера'] }).success).toBe(false)
  })
})

describe('toActivityThumbnail и takeLibraryQuiz для rankorder', () => {
  it('миниатюра не содержит текстов карточек (нулевая утечка порядка)', () => {
    const thumb = toActivityThumbnail(
      {
        type: RANK_ORDER_ACTIVITY,
        head: [{ prompt: VALID_INPUT.prompt, startLabel: VALID_INPUT.startLabel, endLabel: VALID_INPUT.endLabel }],
        questionCount: 3,
      },
      () => null,
    )
    expect(thumb).toEqual({
      type: 'rankorder',
      prompt: VALID_INPUT.prompt,
      startLabel: VALID_INPUT.startLabel,
      endLabel: VALID_INPUT.endLabel,
      itemCount: 3,
    })
    expect(JSON.stringify(thumb)).not.toContain('Меркурий')
  })

  it('takeLibraryQuiz копирует картинки карточек и откатывает копии при ошибке', async () => {
    const removeFiles = vi.fn().mockResolvedValue(undefined)
    const copyFile = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ExternalServiceError('memory-storage', 500))
    const source: LibraryQuizCopyRow = {
      type: 'rankorder',
      title: STORED.title,
      showAnswers: false,
      gradingScale: null,
      groupSlug: STORED.group,
      timerMode: 'none',
      timeLimitSeconds: null,
      introTheme: STORED.introTheme,
      questions: {
        prompt: STORED.prompt,
        startLabel: STORED.startLabel,
        endLabel: STORED.endLabel,
        items: STORED.items,
      },
    }
    const library = { findForCopy: vi.fn().mockResolvedValue(source) } as unknown as LibraryRepository
    const imageCopier: ActivityImageCopier = {
      copyFile,
      createRow: vi.fn().mockResolvedValue(true),
      deleteRows: vi.fn().mockResolvedValue(undefined),
      removeFiles,
    }
    const take = makeTakeLibraryQuiz({
      library,
      countQuizzes: vi.fn().mockResolvedValue(0),
      imageCopier,
      createQuiz: vi.fn() as never,
      createMatching: vi.fn() as never,
      createTrueFalse: vi.fn() as never,
      createFillBlanks: vi.fn() as never,
      createGroupSort: vi.fn() as never,
      createAnagram: vi.fn() as never,
      createFlipPairs: vi.fn() as never,
      createPuzzle: vi.fn(),
      createCrossword: vi.fn() as never,
      createWordSearch: vi.fn() as never,
      createRankOrder: vi.fn() as never,
      createShortAnswer: vi.fn() as never,
      createMissingLetters: async () => ({ id: 'new-missing-letters-id' }),
      createCombo: vi.fn() as never,
    })

    await expect(take(TEACHER_ID, 42)).rejects.toBeInstanceOf(AppError)
    expect(copyFile).toHaveBeenCalledTimes(2)
    expect(removeFiles).toHaveBeenCalledTimes(1)
  })

  it('takeLibraryQuiz сохраняет showAnswers, gradingScale и customGradingScale для rankorder', async () => {
    const customScale = [
      { minPercent: 85, label: 'Отлично' },
      { minPercent: 0, label: 'Попробуй ещё' },
    ]
    const createRankOrder = vi.fn().mockResolvedValue({ id: 'new-rank-order-id' })
    const source: LibraryQuizCopyRow = {
      type: 'rankorder',
      title: STORED.title,
      showAnswers: true,
      gradingScale: 'custom',
      customGradingScale: customScale,
      groupSlug: STORED.group,
      timerMode: 'none',
      timeLimitSeconds: null,
      introTheme: STORED.introTheme,
      questions: {
        prompt: STORED.prompt,
        startLabel: STORED.startLabel,
        endLabel: STORED.endLabel,
        items: [
          { text: 'Меркурий', imageId: null },
          { text: 'Венера', imageId: null },
          { text: 'Земля', imageId: null },
        ],
      },
    }
    const library = { findForCopy: vi.fn().mockResolvedValue(source) } as unknown as LibraryRepository
    const take = makeTakeLibraryQuiz({
      library,
      countQuizzes: vi.fn().mockResolvedValue(0),
      imageCopier: null,
      createQuiz: vi.fn() as never,
      createMatching: vi.fn() as never,
      createTrueFalse: vi.fn() as never,
      createFillBlanks: vi.fn() as never,
      createGroupSort: vi.fn() as never,
      createAnagram: vi.fn() as never,
      createFlipPairs: vi.fn() as never,
      createPuzzle: vi.fn(),
      createCrossword: vi.fn() as never,
      createWordSearch: vi.fn() as never,
      createRankOrder,
      createShortAnswer: vi.fn() as never,
      createMissingLetters: async () => ({ id: 'new-missing-letters-id' }),
      createCombo: vi.fn() as never,
    })

    await expect(take(TEACHER_ID, 42)).resolves.toEqual({ quizId: 'new-rank-order-id', type: 'rankorder' })
    expect(createRankOrder).toHaveBeenCalledWith(
      TEACHER_ID,
      expect.objectContaining({
        showAnswers: true,
        gradingScale: 'custom',
        customGradingScale: customScale,
      }),
      { isPublic: false },
    )
  })
})

describe('AI prompt и parser для rankorder', () => {
  it('buildActivityPrompt и parseActivityOutput корректно работают с rankorder', () => {
    const input = {
      kind: 'rankorder' as const,
      prompt: 'Планеты Солнечной системы',
      ageRange: '9-11' as const,
      count: 4,
      language: 'ru' as const,
    }
    const messages = buildActivityPrompt(input)
    expect(messages).toHaveLength(2)
    expect(messages[0]?.content).toContain('startLabel')

    const parsed = parseActivityOutput(
      JSON.stringify({
        title: 'Планеты от Солнца',
        prompt: 'Расставьте планеты от Солнца',
        startLabel: 'Ближе',
        endLabel: 'Дальше',
        items: ['Меркурий', 'Венера', 'Земля', 'Марс', 'Меркурий'],
      }),
      input,
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok || parsed.data.kind !== RANK_ORDER_ACTIVITY) return
    expect(parsed.data.items).toEqual([
      { text: 'Меркурий', imageId: null },
      { text: 'Венера', imageId: null },
      { text: 'Земля', imageId: null },
      { text: 'Марс', imageId: null },
    ])
  })
})
