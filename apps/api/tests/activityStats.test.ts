import { generateCrosswordLayout } from '@nataskium/shared/crossword'
import {
  ACTIVITY_STATS_BATCH_SIZE,
  activityStatsResponseSchema,
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  FLIP_PAIRS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  MATCHING_ACTIVITY,
  MISSING_LETTERS_ACTIVITY,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  type ActivityKind,
} from '@nataskium/shared/schemas'
import { generateWordSearchLayout } from '@nataskium/shared/word-search'
import { describe, expect, it, vi } from 'vitest'
import { makeFinishGroupSort } from '../src/features/play/application/finishGroupSort'
import { quizVersion } from '../src/features/play/application/quizVersion'
import { makeQuizRouter } from '../src/features/quizzes/presentation/quizRoutes'
import {
  computeStatsContentHash,
  extractStatItemDescriptors,
  makeGetActivityStats,
  makeRecordCompletionStats,
  makeResetActivityStats,
  type OwnedActivityForStats,
  type StatsRepository,
  type PublishedActivityStats,
} from '../src/features/stats'
import { AppError } from '../src/shared/errors'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'

const TEACHER_ID = '00000000-0000-4000-8000-000000000001'
const QUIZ_ID = '00000000-0000-4000-8000-000000000010'

const SAMPLE_QUIZ_CONTENT = [
  {
    text: 'Столица Франции?',
    options: [
      { text: 'Париж', isCorrect: true },
      { text: 'Лион', isCorrect: false },
    ],
  },
  {
    text: '2 + 2 = ?',
    options: [
      { text: '3', isCorrect: false },
      { text: '4', isCorrect: true },
    ],
  },
]

function makeStatsRepoStub(overrides: Partial<StatsRepository> = {}): StatsRepository {
  return {
    findOwnedActivity: vi.fn().mockResolvedValue(null),
    findPublishedStats: vi.fn().mockResolvedValue(null),
    recordCompletion: vi.fn().mockResolvedValue(undefined),
    deleteStats: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

const CROSSWORD_RESULT = generateCrosswordLayout([
  { word: 'МОЛОКО', clue: 'Белый напиток' },
  { word: 'КОРОВА', clue: 'Даёт молоко' },
  { word: 'ВОРОНА', clue: 'Птица' },
])
if (!CROSSWORD_RESULT.ok) throw new Error('Expected valid test crossword layout')
const CROSSWORD_CONTENT = { width: CROSSWORD_RESULT.width, height: CROSSWORD_RESULT.height, words: CROSSWORD_RESULT.words }

const WORD_SEARCH_RESULT = generateWordSearchLayout(['КОТ', 'ДОМ', 'ЛЕС'], { allowDiagonals: false })
if (!WORD_SEARCH_RESULT.ok) throw new Error('Expected valid test word search layout')
const WORD_SEARCH_CONTENT = {
  width: WORD_SEARCH_RESULT.width,
  height: WORD_SEARCH_RESULT.height,
  allowDiagonals: WORD_SEARCH_RESULT.allowDiagonals,
  grid: WORD_SEARCH_RESULT.grid,
  words: WORD_SEARCH_RESULT.words,
}

describe('extractStatItemDescriptors и computeStatsContentHash', () => {
  const cases: Array<{ type: ActivityKind; content: unknown; expectedCount: number; firstLabel: string }> = [
    { type: QUIZ_ACTIVITY, content: SAMPLE_QUIZ_CONTENT, expectedCount: 2, firstLabel: 'Столица Франции?' },
    {
      type: TRUE_FALSE_ACTIVITY,
      content: [
        { statement: 'Земля круглая', answer: true },
        { statement: 'Луна — звезда', answer: false },
      ],
      expectedCount: 2,
      firstLabel: 'Земля круглая',
    },
    {
      type: MATCHING_ACTIVITY,
      content: [
        { term: 'cat', definition: 'кот' },
        { term: 'dog', definition: 'собака' },
      ],
      expectedCount: 2,
      firstLabel: 'cat',
    },
    {
      type: FILL_BLANKS_ACTIVITY,
      content: { segments: ['Солнце встаёт на ', ' и садится на ', '.'], blanks: ['востоке', 'западе'] },
      expectedCount: 2,
      firstLabel: 'востоке',
    },
    {
      type: GROUP_SORT_ACTIVITY,
      content: [
        { name: 'Фрукты', items: ['яблоко', 'груша'] },
        { name: 'Овощи', items: ['морковь', 'свекла'] },
      ],
      expectedCount: 4,
      firstLabel: 'яблоко',
    },
    {
      type: ANAGRAM_ACTIVITY,
      content: [
        { word: 'КОТ', hint: 'Домашнее животное' },
        { word: 'ДОМ' },
      ],
      expectedCount: 2,
      firstLabel: 'КОТ',
    },
    {
      type: CROSSWORD_ACTIVITY,
      content: CROSSWORD_CONTENT,
      expectedCount: CROSSWORD_CONTENT.words.length,
      firstLabel: CROSSWORD_CONTENT.words[0]!.word,
    },
    {
      type: WORD_SEARCH_ACTIVITY,
      content: WORD_SEARCH_CONTENT,
      expectedCount: WORD_SEARCH_CONTENT.words.length,
      firstLabel: WORD_SEARCH_CONTENT.words[0]!.word,
    },
    {
      type: SHORT_ANSWER_ACTIVITY,
      content: [
        { text: 'Химический символ воды?', answers: ['H2O'] },
        { text: 'Столица Италии?', answers: ['Рим'] },
      ],
      expectedCount: 2,
      firstLabel: 'Химический символ воды?',
    },
    {
      type: MISSING_LETTERS_ACTIVITY,
      content: {
        format: 'words',
        answerMode: 'keyboard',
        items: [
          { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: [] }], hint: 'белое', imageId: null },
          { word: 'хлеб', gaps: [{ start: 3, end: 4, distractors: [] }], hint: '', imageId: null },
        ],
      },
      expectedCount: 2,
      firstLabel: 'м[о]локо',
    },
    {
      type: MISSING_LETTERS_ACTIVITY,
      content: {
        format: 'text',
        answerMode: 'choices',
        text: 'Наступила весна',
        gaps: [
          { start: 1, end: 2, distractors: ['о', 'у'] },
          { start: 11, end: 12, distractors: ['и', 'я'] },
        ],
      },
      expectedCount: 2,
      firstLabel: 'а',
    },
    {
      type: COMBO_ACTIVITY,
      content: [
        { kind: 'quiz', question: SAMPLE_QUIZ_CONTENT[0] },
        { kind: 'truefalse', item: { statement: '5 > 3', answer: true } },
        { kind: 'shortanswer', question: { text: 'Цвет неба?', answers: ['синий'] } },
        { kind: 'anagram', item: { word: 'ЛЕС', hint: 'Деревья' } },
      ],
      expectedCount: 4,
      firstLabel: 'Столица Франции?',
    },
  ]

  it.each(cases)('извлекает элементы для типа $type', ({ type, content, expectedCount, firstLabel }) => {
    const descriptors = extractStatItemDescriptors(type, content)
    expect(descriptors).toHaveLength(expectedCount)
    expect(descriptors[0]?.label).toBe(firstLabel)
  })

  it('извлекает дескрипторы missingletters и rankorder внутри combo', () => {
    const descriptors = extractStatItemDescriptors(COMBO_ACTIVITY, [
      {
        kind: 'missingletters',
        answerMode: 'keyboard',
        item: { word: 'молоко', hint: 'Белый напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: [] }] },
      },
      {
        kind: 'rankorder',
        content: {
          prompt: 'От меньшего к большему',
          items: [
            { text: 'один', imageId: null },
            { text: 'два', imageId: null },
            { text: 'три', imageId: null },
          ],
        },
      },
      {
        kind: 'rankorder',
        content: {
          prompt: '',
          items: [
            { text: 'весна', imageId: null },
            { text: 'лето', imageId: null },
            { text: 'осень', imageId: null },
          ],
        },
      },
    ])

    expect(descriptors).toEqual([
      { label: 'молоко', sublabel: 'Белый напиток', blockKind: 'missingletters' },
      { label: 'От меньшего к большему', sublabel: 'один → два → три', blockKind: 'rankorder' },
      { label: 'весна → лето → осень', sublabel: null, blockKind: 'rankorder' },
    ])
  })

  it('возвращает пустой список для неподдерживаемых типов (flippairs, rankorder)', () => {
    expect(extractStatItemDescriptors(FLIP_PAIRS_ACTIVITY, [{ a: { text: '1' }, b: { text: '1' } }])).toEqual([])
    expect(extractStatItemDescriptors(RANK_ORDER_ACTIVITY, [{ text: '1' }, { text: '2' }])).toEqual([])
  })

  it('даёт одинаковый contentHash при разном порядке ключей (JSONB vs JS)', () => {
    const contentA = [{ options: [{ isCorrect: true, text: 'Да' }], text: 'Вопрос?' }]
    const contentB = [{ text: 'Вопрос?', options: [{ text: 'Да', isCorrect: true }] }]
    expect(computeStatsContentHash(QUIZ_ACTIVITY, contentA)).toBe(computeStatsContentHash(QUIZ_ACTIVITY, contentB))
  })

  it('меняет contentHash при изменении текста вопроса, текста/картинки варианта или правильного ответа', () => {
    const base = computeStatsContentHash(QUIZ_ACTIVITY, SAMPLE_QUIZ_CONTENT)
    const editedCorrect = [
      {
        text: 'Столица Франции?',
        options: [
          { text: 'Париж', isCorrect: false },
          { text: 'Лион', isCorrect: true },
        ],
      },
      SAMPLE_QUIZ_CONTENT[1],
    ]
    const editedOptionText = [
      {
        text: 'Столица Франции?',
        options: [
          { text: 'Париж', isCorrect: true },
          { text: 'Марсель', isCorrect: false },
        ],
      },
      SAMPLE_QUIZ_CONTENT[1],
    ]
    const editedOptionImage = [
      {
        text: 'Столица Франции?',
        options: [
          { text: 'Париж', imageId: '00000000-0000-4000-8000-000000000099', isCorrect: true },
          { text: 'Лион', isCorrect: false },
        ],
      },
      SAMPLE_QUIZ_CONTENT[1],
    ]
    expect(computeStatsContentHash(QUIZ_ACTIVITY, editedCorrect)).not.toBe(base)
    expect(computeStatsContentHash(QUIZ_ACTIVITY, editedOptionText)).not.toBe(base)
    expect(computeStatsContentHash(QUIZ_ACTIVITY, editedOptionImage)).not.toBe(base)
  })

  it('меняет contentHash при изменении answerMode или дистракторов в missingletters', () => {
    const keyboard = {
      format: 'words',
      answerMode: 'keyboard',
      items: [
        { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: [] }], hint: '', imageId: null },
        { word: 'хлеб', gaps: [{ start: 3, end: 4, distractors: [] }], hint: '', imageId: null },
      ],
    }
    const choicesA = {
      format: 'words',
      answerMode: 'choices',
      items: [
        { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }], hint: '', imageId: null },
        { word: 'хлеб', gaps: [{ start: 3, end: 4, distractors: ['п', 'в'] }], hint: '', imageId: null },
      ],
    }
    const choicesB = {
      format: 'words',
      answerMode: 'choices',
      items: [
        { word: 'молоко', gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }], hint: '', imageId: null },
        { word: 'хлеб', gaps: [{ start: 3, end: 4, distractors: ['п', 'в'] }], hint: '', imageId: null },
      ],
    }
    const hashKeyboard = computeStatsContentHash(MISSING_LETTERS_ACTIVITY, keyboard)
    const hashChoicesA = computeStatsContentHash(MISSING_LETTERS_ACTIVITY, choicesA)
    const hashChoicesB = computeStatsContentHash(MISSING_LETTERS_ACTIVITY, choicesB)
    expect(hashChoicesA).not.toBe(hashKeyboard)
    expect(hashChoicesB).not.toBe(hashChoicesA)
  })
})

describe('getActivityStats', () => {
  it('бросает 404 для чужого или удалённого задания', async () => {
    const getStats = makeGetActivityStats({ stats: makeStatsRepoStub() })
    await expect(getStats(TEACHER_ID, QUIZ_ID)).rejects.toMatchObject({ status: 404 })
  })

  it('возвращает supported: false для flippairs', async () => {
    const owned: OwnedActivityForStats = {
      id: QUIZ_ID,
      type: FLIP_PAIRS_ACTIVITY,
      title: 'Пары',
      questions: [],
    }
    const statsRepo = makeStatsRepoStub({ findOwnedActivity: vi.fn().mockResolvedValue(owned) })
    const getStats = makeGetActivityStats({ stats: statsRepo })

    const res = await getStats(TEACHER_ID, QUIZ_ID)
    expect(res).toEqual({
      activityId: QUIZ_ID,
      type: FLIP_PAIRS_ACTIVITY,
      title: 'Пары',
      supported: false,
      completions: 0,
      averagePercent: null,
      items: [],
    })
    expect(statsRepo.findPublishedStats).not.toHaveBeenCalled()
  })

  it('считает averagePercent, wrong и errorRate при совпадении contentHash', async () => {
    const owned: OwnedActivityForStats = {
      id: QUIZ_ID,
      type: QUIZ_ACTIVITY,
      title: 'Тест',
      questions: SAMPLE_QUIZ_CONTENT,
    }
    const stored: PublishedActivityStats = {
      contentHash: computeStatsContentHash(QUIZ_ACTIVITY, SAMPLE_QUIZ_CONTENT),
      completions: ACTIVITY_STATS_BATCH_SIZE,
      percentSum: 300n,
      items: [
        { itemIndex: 0, attempts: 5, correct: 1 },
        { itemIndex: 1, attempts: 5, correct: 5 },
      ],
    }
    const getStats = makeGetActivityStats({
      stats: makeStatsRepoStub({
        findOwnedActivity: vi.fn().mockResolvedValue(owned),
        findPublishedStats: vi.fn().mockResolvedValue(stored),
      }),
    })

    const res = await getStats(TEACHER_ID, QUIZ_ID)
    expect(res.supported).toBe(true)
    expect(res.completions).toBe(5)
    expect(res.averagePercent).toBe(60)
    expect(res.items).toEqual([
      { index: 0, label: 'Столица Франции?', sublabel: null, attempts: 5, correct: 1, wrong: 4, errorRate: 80 },
      { index: 1, label: '2 + 2 = ?', sublabel: null, attempts: 5, correct: 5, wrong: 0, errorRate: 0 },
    ])
  })

  it.each([1, 4, 6, 9])('не отдаёт неполную группу (%i), даже если хранилище её вернуло', async (completions) => {
    const owned: OwnedActivityForStats = {
      id: QUIZ_ID, type: QUIZ_ACTIVITY, title: 'Тест', questions: SAMPLE_QUIZ_CONTENT,
    }
    const stats = makeStatsRepoStub({
      findOwnedActivity: vi.fn().mockResolvedValue(owned),
      findPublishedStats: vi.fn().mockResolvedValue({
        contentHash: computeStatsContentHash(owned.type, owned.questions),
        completions, percentSum: BigInt(completions * 100),
        items: [{ itemIndex: 0, attempts: completions, correct: completions }],
      }),
    })
    expect(await makeGetActivityStats({ stats })(TEACHER_ID, QUIZ_ID)).toMatchObject({
      supported: true, completions: 0, averagePercent: null, items: [],
    })
    expect(stats.findPublishedStats).toHaveBeenCalledExactlyOnceWith(QUIZ_ID, TEACHER_ID)
  })

  it('схема отчёта не принимает средний балл или значения вопросов до первой группы', () => {
    const base = { activityId: QUIZ_ID, type: QUIZ_ACTIVITY, title: 'Тест', supported: true }
    expect(activityStatsResponseSchema.safeParse({ ...base, completions: 0, averagePercent: null, items: [] }).success).toBe(true)
    expect(activityStatsResponseSchema.safeParse({ ...base, completions: 4, averagePercent: 75, items: [] }).success).toBe(false)
    expect(activityStatsResponseSchema.safeParse({ ...base, completions: 0, averagePercent: 75, items: [] }).success).toBe(false)
    expect(activityStatsResponseSchema.safeParse({
      ...base, completions: 0, averagePercent: null,
      items: [{ index: 0, label: 'Вопрос', sublabel: null, attempts: 1, correct: 1, wrong: 0, errorRate: 0 }],
    }).success).toBe(false)
  })

  it('игнорирует устаревшую статистику, если contentHash не совпадает (вопросы редактировались)', async () => {
    const owned: OwnedActivityForStats = {
      id: QUIZ_ID,
      type: QUIZ_ACTIVITY,
      title: 'Тест',
      questions: SAMPLE_QUIZ_CONTENT,
    }
    const stale: PublishedActivityStats = {
      contentHash: '0'.repeat(64),
      completions: 10,
      percentSum: 800n,
      items: [{ itemIndex: 0, attempts: 10, correct: 2 }],
    }
    const getStats = makeGetActivityStats({
      stats: makeStatsRepoStub({
        findOwnedActivity: vi.fn().mockResolvedValue(owned),
        findPublishedStats: vi.fn().mockResolvedValue(stale),
      }),
    })

    const res = await getStats(TEACHER_ID, QUIZ_ID)
    expect(res.completions).toBe(0)
    expect(res.averagePercent).toBeNull()
    expect(res.items).toEqual([])
  })
})

describe('resetActivityStats и recordCompletionStats', () => {
  it('resetActivityStats проверяет владельца и удаляет статистику', async () => {
    const deleteStats = vi.fn().mockResolvedValue(undefined)
    const owned: OwnedActivityForStats = {
      id: QUIZ_ID,
      type: QUIZ_ACTIVITY,
      title: 'Тест',
      questions: SAMPLE_QUIZ_CONTENT,
    }
    const reset = makeResetActivityStats({
      stats: makeStatsRepoStub({
        findOwnedActivity: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(owned),
        deleteStats,
      }),
    })

    await expect(reset(TEACHER_ID, QUIZ_ID)).rejects.toMatchObject({ status: 404 })
    expect(deleteStats).not.toHaveBeenCalled()

    await reset(TEACHER_ID, QUIZ_ID)
    expect(deleteStats).toHaveBeenCalledWith(QUIZ_ID, TEACHER_ID)
  })

  it('recordCompletionStats ограничивает percent в [0, 100] и не падает при ошибке БД', async () => {
    const recordCompletion = vi.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce(undefined)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const record = makeRecordCompletionStats({ stats: makeStatsRepoStub({ recordCompletion }) })

    await expect(
      record({ quizId: QUIZ_ID, type: QUIZ_ACTIVITY, content: SAMPLE_QUIZ_CONTENT, percent: 150, itemCorrect: [true, false] }),
    ).resolves.toBeUndefined()
    expect(recordCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        quizId: QUIZ_ID,
        percent: 100,
        itemCorrect: [true, false],
        contentHash: computeStatsContentHash(QUIZ_ACTIVITY, SAMPLE_QUIZ_CONTENT),
      }),
    )
    expect(errorSpy).toHaveBeenCalledTimes(1)
    errorSpy.mockRestore()
  })

  it('recordCompletionStats пропускает неподдерживаемые типы, пустой/слишком длинный itemCorrect и NaN', async () => {
    const recordCompletion = vi.fn()
    const record = makeRecordCompletionStats({ stats: makeStatsRepoStub({ recordCompletion }) })

    await record({ quizId: QUIZ_ID, type: FLIP_PAIRS_ACTIVITY, content: [], percent: 100, itemCorrect: [true] })
    await record({ quizId: QUIZ_ID, type: QUIZ_ACTIVITY, content: [], percent: 100, itemCorrect: [] })
    await record({ quizId: QUIZ_ID, type: QUIZ_ACTIVITY, content: [], percent: 100, itemCorrect: Array(101).fill(true) })
    await record({ quizId: QUIZ_ID, type: QUIZ_ACTIVITY, content: [], percent: Number.NaN, itemCorrect: [true] })
    expect(recordCompletion).not.toHaveBeenCalled()
  })
})

describe('finishGroupSort маппинг канонических индексов для статистики', () => {
  it('записывает itemCorrect в каноническом порядке groups.flatMap(g => g.items), независимо от порядка ответа', async () => {
    const updatedAt = new Date('2026-12-13T10:00:00.000Z')
    const activity = {
      id: QUIZ_ID,
      showAnswers: true,
      gradingScale: null,
      customGradingScale: null,
      updatedAt,
      groups: [
        { name: 'Фрукты', items: ['яблоко', 'груша'] },
        { name: 'Овощи', items: ['морковь'] },
      ],
    }
    const recordStats = vi.fn().mockResolvedValue(undefined)
    const finish = makeFinishGroupSort({
      groupSort: { findByShareToken: vi.fn().mockResolvedValue(activity) },
      recordStats,
    })

    // Учащийся прислал карточки в перемешанном порядке: морковь верно (1), груша неверно (1), яблоко верно (0)
    await finish('abcdefghijklmnopqrstuv', {
      version: quizVersion(activity),
      answers: [
        { item: 'морковь', groupIndex: 1 },
        { item: 'груша', groupIndex: 1 },
        { item: 'яблоко', groupIndex: 0 },
      ],
    })

    // Канонический порядок: 0='яблоко' (true), 1='груша' (false), 2='морковь' (true)
    expect(recordStats).toHaveBeenCalledWith(
      expect.objectContaining({
        quizId: QUIZ_ID,
        type: GROUP_SORT_ACTIVITY,
        itemCorrect: [true, false, true],
      }),
    )
  })
})

describe('quizRoutes GET/DELETE /:id/stats', () => {
  function buildRouter(overrides: Pick<Parameters<typeof makeQuizRouter>[0], 'getQuizStats' | 'resetQuizStats'>) {
    const limiter = createRateLimiter({ max: 100, windowMs: 60_000, maxTrackedKeys: 100 })
    const router = makeQuizRouter({
      listQuizzes: vi.fn().mockResolvedValue({ quizzes: [] }),
      listTrashedQuizzes: vi.fn().mockResolvedValue({ quizzes: [] }),
      getQuiz: vi.fn(),
      createQuiz: vi.fn(),
      updateQuiz: vi.fn(),
      deleteQuiz: vi.fn(),
      restoreQuiz: vi.fn(),
      permanentDeleteQuiz: vi.fn(),
      moveQuizToFolder: vi.fn(),
      getQuizStats: overrides.getQuizStats,
      resetQuizStats: overrides.resetQuizStats,
      imageUrl: () => null,
      requireAuth: async (c, next) => {
        c.set('teacherId', TEACHER_ID)
        await next()
      },
      limiters: { read: limiter, write: limiter, create: limiter },
    })
    router.onError(makeErrorHandler(false))
    return router
  }

  it('возвращает 200 для GET /:id/stats и 204 для DELETE /:id/stats', async () => {
    const payload = {
      activityId: QUIZ_ID,
      type: QUIZ_ACTIVITY,
      title: 'Тест',
      supported: true,
      completions: ACTIVITY_STATS_BATCH_SIZE,
      averagePercent: 50,
      items: [],
    }
    const getQuizStats = vi.fn().mockResolvedValue(payload)
    const resetQuizStats = vi.fn().mockResolvedValue(undefined)
    const router = buildRouter({ getQuizStats, resetQuizStats })

    const getRes = await router.request(`/${QUIZ_ID}/stats`, { method: 'GET' })
    expect(getRes.status).toBe(200)
    expect(getRes.headers.get('cache-control')).toBe('private, no-store')
    expect(await getRes.json()).toEqual(payload)
    expect(getQuizStats).toHaveBeenCalledWith(TEACHER_ID, QUIZ_ID)

    const delRes = await router.request(`/${QUIZ_ID}/stats`, { method: 'DELETE' })
    expect(delRes.status).toBe(204)
    expect(resetQuizStats).toHaveBeenCalledWith(TEACHER_ID, QUIZ_ID)
  })

  it('отклоняет невалидный UUID со статусом 404 (не раскрывая формат) и возвращает 404 для чужого задания', async () => {
    const getQuizStats = vi.fn().mockRejectedValue(new AppError(404, 'Activity not found'))
    const router = buildRouter({ getQuizStats })

    const badRes = await router.request('/not-a-uuid/stats', { method: 'GET' })
    expect(badRes.status).toBe(404)
    expect(getQuizStats).not.toHaveBeenCalled()

    const foreignRes = await router.request(`/${QUIZ_ID}/stats`, { method: 'GET' })
    expect(foreignRes.status).toBe(404)
  })
})
