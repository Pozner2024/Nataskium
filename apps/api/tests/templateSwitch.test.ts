import { randomUUID } from 'node:crypto'
import {
  MAX_QUIZZES_PER_TEACHER,
  type QuizQuestion,
} from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { makeTokenService } from '../src/features/auth'
import { Prisma, type PrismaClient } from '../src/generated/prisma/client'
import {
  makeTakeLibraryQuiz,
  type LibraryQuizCopyRow,
  type LibraryRepository,
} from '../src/features/library'
import {
  makeFinishQuiz,
  makeFinishShortAnswer,
  makeGetPlayActivity,
  makePlayActivityResolver,
} from '../src/features/play'
import { quizVersion } from '../src/features/play/application/quizVersion'
import { makeConvertQuiz, makeGetCompatibleTemplates } from '../src/features/quizzes'
import type { ActivityCopyCreators, ActivityImageCopier, RawActivityRow } from '../src/shared/application'
import { AppError, ExternalServiceError, UnauthorizedError } from '../src/shared/errors'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from './fakes/testApp'

const OWNER_ID = '00000000-0000-4000-8000-000000000001'
const OTHER_ID = '00000000-0000-4000-8000-000000000002'
const QUIZ_ID = '00000000-0000-4000-8000-000000000010'
const FOLDER_ID = '00000000-0000-4000-8000-000000000099'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const UPDATED_AT = new Date('2026-12-14T12:00:00.000Z')
const IMG_1 = '11111111-1111-4111-8111-111111111111'
const IMG_2 = '22222222-2222-4222-8222-222222222222'

const SAMPLE_QUESTIONS: QuizQuestion[] = [
  {
    text: 'Белый напиток',
    imageId: null,
    options: [
      { text: 'молоко', isCorrect: true, imageId: null },
      { text: 'вода', isCorrect: false, imageId: null },
    ],
  },
  {
    text: 'Даёт молоко',
    imageId: null,
    options: [
      { text: 'корова', isCorrect: true, imageId: null },
      { text: 'лошадь', isCorrect: false, imageId: null },
    ],
  },
  {
    text: 'Серая птица',
    imageId: null,
    options: [
      { text: 'ворона', isCorrect: true, imageId: null },
      { text: 'синица', isCorrect: false, imageId: null },
    ],
  },
]

const QUESTIONS_WITH_IMAGES: QuizQuestion[] = [
  {
    text: 'Белый напиток',
    imageId: IMG_1,
    options: [
      { text: 'молоко', isCorrect: true, imageId: null },
      { text: 'вода', isCorrect: false, imageId: null },
    ],
  },
  {
    text: 'Даёт молоко',
    imageId: IMG_2,
    options: [
      { text: 'корова', isCorrect: true, imageId: null },
      { text: 'лошадь', isCorrect: false, imageId: null },
    ],
  },
  {
    text: 'Серая птица',
    imageId: null,
    options: [
      { text: 'ворона', isCorrect: true, imageId: null },
      { text: 'синица', isCorrect: false, imageId: null },
    ],
  },
]

function makeRawRow(overrides: Partial<RawActivityRow> = {}): RawActivityRow {
  return {
    id: QUIZ_ID,
    teacherId: OWNER_ID,
    type: 'quiz',
    title: 'Слова',
    showAnswers: true,
    shuffleQuestions: true,
    gradingScale: 'five',
    customGradingScale: null,
    groupSlug: 'other',
    timerMode: 'none',
    timeLimitSeconds: null,
    introTheme: 'nataskium-night',
    questions: SAMPLE_QUESTIONS,
    folderId: null,
    updatedAt: UPDATED_AT,
    ...overrides,
  }
}

function makeCopyCreators() {
  return {
    createQuiz: vi.fn<ActivityCopyCreators['createQuiz']>(async () => ({ id: 'copy-quiz' })),
    createMatching: vi.fn<ActivityCopyCreators['createMatching']>(async () => ({ id: 'copy-matching' })),
    createTrueFalse: vi.fn<ActivityCopyCreators['createTrueFalse']>(async () => ({ id: 'copy-truefalse' })),
    createFillBlanks: vi.fn<ActivityCopyCreators['createFillBlanks']>(async () => ({ id: 'copy-fillblanks' })),
    createGroupSort: vi.fn<ActivityCopyCreators['createGroupSort']>(async () => ({ id: 'copy-groupsort' })),
    createAnagram: vi.fn<ActivityCopyCreators['createAnagram']>(async () => ({ id: 'copy-anagram' })),
    createFlipPairs: vi.fn<ActivityCopyCreators['createFlipPairs']>(async () => ({ id: 'copy-flippairs' })),
    createCrossword: vi.fn<ActivityCopyCreators['createCrossword']>(async () => ({ id: 'copy-crossword' })),
    createWordSearch: vi.fn<ActivityCopyCreators['createWordSearch']>(async () => ({ id: 'copy-wordsearch' })),
    createShortAnswer: vi.fn<ActivityCopyCreators['createShortAnswer']>(async () => ({ id: 'copy-shortanswer' })),
    createMissingLetters: vi.fn<ActivityCopyCreators['createMissingLetters']>(async () => ({ id: 'copy-missingletters' })),
  }
}

function makeFakeCopier(options: { failCopyOn?: (from: string) => boolean } = {}) {
  const copies: Array<{ from: string; to: string }> = []
  const rows: Array<{ id: string; teacherId: string }> = []
  const deletedRows: string[] = []
  const removedFiles: string[] = []
  const log: string[] = []

  const copier: ActivityImageCopier = {
    async copyFile(from, to) {
      log.push('copyFile')
      if (options.failCopyOn?.(from)) {
        throw new ExternalServiceError('s3', 502)
      }
      copies.push({ from, to })
    },
    async createRow(imageId, teacherId) {
      log.push('createRow')
      rows.push({ id: imageId, teacherId })
      return true
    },
    async deleteRows(imageIds) {
      log.push('deleteRows')
      deletedRows.push(...imageIds)
    },
    async removeFiles(imageIds) {
      log.push('removeFiles')
      removedFiles.push(...imageIds)
    },
  }

  return { copier, copies, rows, deletedRows, removedFiles, log }
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
    throw new Error('Expected promise to reject')
  } catch (error) {
    return error
  }
}

describe('makePlayActivityResolver и отключение статистики ADR-0022 при переключении', () => {
  it('allowSwitch=false: гость и чужой учитель не получают compatibleTemplates и получают null на ?template=', async () => {
    const resolver = makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => makeRawRow() },
      allowSwitch: false,
    })

    const guest = await resolver.resolveForGet(SHARE_TOKEN)
    expect(guest?.entry.type).toBe('quiz')
    expect(guest?.compatibleTemplates).toBeUndefined()

    const foreign = await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID })
    expect(foreign?.entry.type).toBe('quiz')
    expect(foreign?.compatibleTemplates).toBeUndefined()

    expect(await resolver.resolveForGet(SHARE_TOKEN, { template: 'shortanswer' })).toBeNull()
    expect(await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID, template: 'shortanswer' })).toBeNull()
    expect(await resolver.sources.shortAnswer.findByShareToken(SHARE_TOKEN, { template: 'shortanswer' })).toBeNull()
  })

  it('allowSwitch=false: владелец получает originalType, compatibleTemplates и может переключить шаблон; несовместимый и mismatch → null', async () => {
    const resolver = makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => makeRawRow() },
      allowSwitch: false,
    })
    const getPlay = makeGetPlayActivity({
      resolver,
      imageUrl: () => null,
      shuffle: (items) => [...items],
    })

    const orig = await getPlay(SHARE_TOKEN, { requesterTeacherId: OWNER_ID })
    expect(orig.type).toBe('quiz')
    expect(orig.originalType).toBe('quiz')
    expect(orig.compatibleTemplates).toContain('shortanswer')
    expect(orig.compatibleTemplates).toContain('matching')

    const switched = await getPlay(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'shortanswer' })
    expect(switched.type).toBe('shortanswer')
    expect(switched.originalType).toBe('quiz')
    expect(switched.compatibleTemplates).toContain('shortanswer')

    // Несовместимый шаблон
    expect(await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'rankorder' })).toBeNull()
    expect(await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'combo' })).toBeNull()

    // Несоответствие эндпоинта check/finish
    expect(
      await resolver.sources.anagram.findByShareToken(SHARE_TOKEN, {
        requesterTeacherId: OWNER_ID,
        template: 'shortanswer',
      }),
    ).toBeNull()
    expect(
      await resolver.sources.shortAnswer.findByShareToken(SHARE_TOKEN, {
        requesterTeacherId: OWNER_ID,
      }),
    ).toBeNull()
  })

  it('allowSwitch=true (библиотека): работает без авторизации и отдаёт originalType + compatibleTemplates', async () => {
    const resolver = makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => makeRawRow() },
      allowSwitch: true,
    })
    const getPlay = makeGetPlayActivity({
      resolver,
      imageUrl: () => null,
      shuffle: (items) => [...items],
    })

    const orig = await getPlay(SHARE_TOKEN)
    expect(orig.originalType).toBe('quiz')
    expect(orig.compatibleTemplates).toContain('matching')

    const switched = await getPlay(SHARE_TOKEN, { template: 'matching' })
    expect(switched.type).toBe('matching')
    expect(switched.originalType).toBe('quiz')
  })

  it('finish* не вызывает recordStats при isSwitched=true, но вызывает при isSwitched=false', async () => {
    const resolver = makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => makeRawRow() },
      allowSwitch: false,
    })
    const recordStats = vi.fn(async () => {})
    const finishQuiz = makeFinishQuiz({ quizzes: resolver.sources.quizzes, recordStats })
    const finishShortAnswer = makeFinishShortAnswer({ shortAnswer: resolver.sources.shortAnswer, recordStats })

    const version = quizVersion({ updatedAt: UPDATED_AT })

    // Переключённый шаблон → статистика НЕ пишется
    const switchedRes = await finishShortAnswer(
      SHARE_TOKEN,
      { version, answers: ['молоко', 'корова', 'ворона'] },
      { requesterTeacherId: OWNER_ID, template: 'shortanswer' },
    )
    expect(switchedRes.result.percent).toBe(100)
    expect(recordStats).not.toHaveBeenCalled()

    // Оригинальный шаблон → статистика пишется
    const origRes = await finishQuiz(SHARE_TOKEN, { version, answers: [[0], [0], [0]] })
    expect(origRes.result.percent).toBe(100)
    expect(recordStats).toHaveBeenCalledTimes(1)
  })
})

describe('библиотека: смена шаблона, когда учитель скрыл ответы', () => {
  function libraryResolver(overrides: Partial<RawActivityRow>) {
    return makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => makeRawRow({ showAnswers: false, ...overrides }) },
      allowSwitch: true,
    })
  }

  const PAIRS = [
    { term: 'молоко', definition: 'Белый напиток' },
    { term: 'корова', definition: 'Даёт молоко' },
    { term: 'ворона', definition: 'Серая птица' },
  ]
  const SHORT_ANSWERS = PAIRS.map(({ term, definition }) => ({ text: definition, imageId: null, answers: [term] }))
  const REVEALING = ['matching', 'fillblanks', 'groupsort', 'flippairs', 'missingletters'] as const

  it('викторина: гостю остаются форматы без ответов, остальные — 404 и в GET, и в finish', async () => {
    const resolver = libraryResolver({})

    const guest = await resolver.resolveForGet(SHARE_TOKEN)
    expect(guest?.compatibleTemplates).toEqual(['shortanswer', 'anagram', 'wordsearch'])
    for (const template of REVEALING) {
      expect(await resolver.resolveForGet(SHARE_TOKEN, { template })).toBeNull()
    }
    expect(await resolver.sources.matchings.findByShareToken(SHARE_TOKEN, { template: 'matching' })).toBeNull()
    expect((await resolver.resolveForGet(SHARE_TOKEN, { template: 'anagram' }))?.entry.type).toBe('anagram')
  })

  it('вошедший учитель, даже не автор, видит все форматы и переключает на любой', async () => {
    const resolver = libraryResolver({})
    const context = { requesterTeacherId: OTHER_ID }

    const teacher = await resolver.resolveForGet(SHARE_TOKEN, context)
    expect(teacher?.compatibleTemplates).toEqual(expect.arrayContaining(['matching', 'flippairs', 'missingletters']))
    expect((await resolver.resolveForGet(SHARE_TOKEN, { ...context, template: 'flippairs' }))?.entry.type).toBe('flippairs')
  })

  it('викторина доступна гостю, только если тексты ответов и так видны в исходном задании', async () => {
    const matching = libraryResolver({ type: 'matching', questions: PAIRS })
    const matchingTemplates = (await matching.resolveForGet(SHARE_TOKEN))?.compatibleTemplates
    expect(matchingTemplates).toContain('quiz')
    expect(matchingTemplates).not.toContain('flippairs')
    expect(matchingTemplates).not.toContain('missingletters')
    expect(matchingTemplates).not.toContain('crossword')
    expect(await matching.resolveForGet(SHARE_TOKEN, { template: 'crossword' })).toBeNull()
    expect(
      (await matching.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID, template: 'crossword' }))?.entry.type,
    ).toBe('crossword')

    const shortAnswer = libraryResolver({ type: 'shortanswer', questions: SHORT_ANSWERS })
    expect((await shortAnswer.resolveForGet(SHARE_TOKEN))?.compatibleTemplates).not.toContain('quiz')
    expect(await shortAnswer.resolveForGet(SHARE_TOKEN, { template: 'quiz' })).toBeNull()
  })

  it('сортировка → quiz/shortanswer и порядок → anagram: живое переключение перемешивает порядок на сервере', async () => {
    const groups = [
      { name: 'Фрукты', items: ['яблоко', 'груша', 'слива', 'вишня', 'персик'] },
      { name: 'Овощи', items: ['морковь', 'огурец', 'тыква', 'капуста', 'редис'] },
    ]
    const groupSort = libraryResolver({ type: 'groupsort', questions: groups })
    const rawOrder = groups.flatMap((g) => g.items)

    const asQuiz = await groupSort.resolveForGet(SHARE_TOKEN, { template: 'quiz' })
    const quizFromSource = await groupSort.sources.quizzes.findByShareToken(SHARE_TOKEN, { template: 'quiz' })
    expect(asQuiz?.entry.type).toBe('quiz')
    if (asQuiz?.entry.type === 'quiz') {
      const texts = asQuiz.entry.activity.questions.map((q) => q.text)
      expect(texts).not.toEqual(rawOrder)
      expect(quizFromSource?.questions.map((q) => q.text)).toEqual(texts)
    }

    const asShort = await groupSort.resolveForGet(SHARE_TOKEN, { template: 'shortanswer' })
    const shortFromSource = await groupSort.sources.shortAnswer.findByShareToken(SHARE_TOKEN, { template: 'shortanswer' })
    expect(asShort?.entry.type).toBe('shortanswer')
    if (asShort?.entry.type === 'shortanswer') {
      const texts = asShort.entry.activity.questions.map((q) => q.text)
      expect(texts).not.toEqual(rawOrder)
      expect(shortFromSource?.questions.map((q) => q.text)).toEqual(texts)
    }

    const rankItems = ['альфа', 'бета', 'гамма', 'дельта', 'эпсилон', 'дзета'].map((text) => ({ text, imageId: null }))
    const rankOrder = libraryResolver({
      type: 'rankorder',
      questions: { prompt: '', startLabel: '', endLabel: '', items: rankItems },
    })
    const asAnagram = await rankOrder.resolveForGet(SHARE_TOKEN, { template: 'anagram' })
    expect(asAnagram?.entry.type).toBe('anagram')
    if (asAnagram?.entry.type === 'anagram') {
      expect(asAnagram.entry.activity.items.map((item) => item.word)).not.toEqual(rankItems.map((i) => i.text))
    }
  })

  it('анаграмма закрыта гостю, если её подсказка сразу показывает пару, группу или пропуск', async () => {
    const sources: Partial<RawActivityRow>[] = [
      { type: 'matching', questions: PAIRS },
      { type: 'groupsort', questions: [{ name: 'Фрукты', items: ['яблоко', 'груша'] }, { name: 'Овощи', items: ['морковь', 'огурец'] }] },
      { type: 'fillblanks', questions: { segments: ['Кошка пьёт ', ', корова даёт ', '.'], blanks: ['воду', 'молоко'] } },
    ]
    for (const source of sources) {
      const resolver = libraryResolver(source)
      expect((await resolver.resolveForGet(SHARE_TOKEN))?.compatibleTemplates).not.toContain('anagram')
      expect(await resolver.resolveForGet(SHARE_TOKEN, { template: 'anagram' })).toBeNull()
      const teacher = await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID, template: 'anagram' })
      expect(teacher?.entry.type).toBe('anagram')
    }
  })

  it('анаграмма закрыта гостю, если рядом с её буквами видно слово с пропуском; викторина из такого задания тоже закрыта', async () => {
    const item = (word: string, hint: string) => ({ word, hint, imageId: null, gaps: [{ start: 1, end: 2, distractors: [] }] })
    const items = [item('молоко', 'Белый напиток'), item('корова', 'Даёт молоко'), item('ворона', 'Серая птица')]
    const sources: Partial<RawActivityRow>[] = [
      { type: 'missingletters', questions: { format: 'words', answerMode: 'keyboard', items } },
      { type: 'combo', questions: items.map((block) => ({ kind: 'missingletters', answerMode: 'keyboard', item: block })) },
    ]
    for (const source of sources) {
      const resolver = libraryResolver(source)
      const guestTemplates = (await resolver.resolveForGet(SHARE_TOKEN))?.compatibleTemplates
      expect(guestTemplates).not.toContain('anagram')
      expect(guestTemplates).not.toContain('quiz')
      expect(await resolver.resolveForGet(SHARE_TOKEN, { template: 'anagram' })).toBeNull()
      const teacher = await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID, template: 'anagram' })
      expect(teacher?.entry.type).toBe('anagram')
    }
  })

  it('кроссворд закрыт гостю из любого задания: проверка по одному слову подтвердила бы скрытый ответ', async () => {
    const items = PAIRS.map(({ term, definition }) => ({ word: term, hint: definition, imageId: null }))
    const gapped = items.map((item) => ({ ...item, gaps: [{ start: 1, end: 2, distractors: [] }] }))
    const sources: Partial<RawActivityRow>[] = [
      {},
      { type: 'matching', questions: PAIRS },
      { type: 'anagram', questions: PAIRS.map(({ term, definition }) => ({ word: term, hint: definition })) },
      { type: 'shortanswer', questions: SHORT_ANSWERS },
      { type: 'missingletters', questions: { format: 'words', answerMode: 'keyboard', items: gapped } },
      { type: 'combo', questions: SHORT_ANSWERS.map((item) => ({ kind: 'shortanswer', question: item })) },
    ]
    for (const source of sources) {
      const resolver = libraryResolver(source)
      expect((await resolver.resolveForGet(SHARE_TOKEN))?.compatibleTemplates).not.toContain('crossword')
      expect(await resolver.resolveForGet(SHARE_TOKEN, { template: 'crossword' })).toBeNull()
      expect(await resolver.sources.crossword.findByShareToken(SHARE_TOKEN, { template: 'crossword' })).toBeNull()
      const teacher = await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID, template: 'crossword' })
      expect(teacher?.entry.type).toBe('crossword')
    }
  })

  it('слова в анаграмме и поиске слов перемешаны, порядок одинаков при каждом запросе', async () => {
    const words = ['альфа', 'бета', 'гамма', 'дельта', 'эпсилон', 'дзета']
    const content = { prompt: 'По алфавиту', startLabel: '', endLabel: '', items: words.map((text) => ({ text, imageId: null })) }
    const rankOrder = libraryResolver({ type: 'rankorder', questions: content })
    const combo = libraryResolver({
      type: 'combo',
      questions: [{ kind: 'truefalse', item: { statement: 'Альфа — первая буква', answer: true } }, { kind: 'rankorder', content }],
    })
    const groupSort = libraryResolver({
      type: 'groupsort',
      questions: [{ name: 'А', items: words.slice(0, 3) }, { name: 'Б', items: words.slice(3) }],
    })

    for (const resolver of [rankOrder, combo, groupSort]) {
      const wordSearch = await resolver.sources.wordSearch.findByShareToken(SHARE_TOKEN, { template: 'wordsearch' })
      const found = wordSearch?.content.words.map(({ word }) => word.toLowerCase())
      expect(found?.toSorted()).toEqual(words.toSorted())
      expect(found).not.toEqual(words)
      const again = await resolver.sources.wordSearch.findByShareToken(SHARE_TOKEN, { template: 'wordsearch' })
      expect(again?.content.words).toEqual(wordSearch?.content.words)
    }

    const anagram = await combo.sources.anagram.findByShareToken(SHARE_TOKEN, { template: 'anagram' })
    const anagramWords = anagram?.items.map(({ word }) => word.toLowerCase())
    expect(anagramWords?.toSorted()).toEqual(words.toSorted())
    expect(anagramWords).not.toEqual(words)
  })

  it('«Открой пары»: скрывать нечего, набор форматов гостя такой же, как у учителя', async () => {
    const cards = PAIRS.map(({ term }) => ({ text: term, imageId: null }))
    const resolver = libraryResolver({ type: 'flippairs', gradingScale: null, questions: cards })

    const guest = await resolver.resolveForGet(SHARE_TOKEN)
    const teacher = await resolver.resolveForGet(SHARE_TOKEN, { requesterTeacherId: OTHER_ID })
    expect(guest?.compatibleTemplates).toContain('missingletters')
    expect(guest?.compatibleTemplates).toEqual(teacher?.compatibleTemplates)
  })
})

describe('makeGetCompatibleTemplates и makeConvertQuiz', () => {
  it('getCompatibleTemplates: 404 для чужого/несуществующего задания и корректный список для владельца', async () => {
    const getCompat = makeGetCompatibleTemplates({
      activities: {
        findOwnedAny: async (id, teacherId) => (id === QUIZ_ID && teacherId === OWNER_ID ? makeRawRow() : null),
      },
    })

    const foreignErr = await rejection(getCompat(OTHER_ID, QUIZ_ID))
    expect(foreignErr).toBeInstanceOf(AppError)
    expect((foreignErr as AppError).status).toBe(404)

    const result = await getCompat(OWNER_ID, QUIZ_ID)
    expect(result.compatibleTemplates).toContain('shortanswer')
    expect(result.details.some((d) => d.type === 'shortanswer' && d.keptCount === 3 && d.totalCount === 3)).toBe(true)
  })

  it('convertQuiz: 404 на чужое, 400 на тот же или несовместимый тип, 409 при лимите 100', async () => {
    const creators = makeCopyCreators()
    let count = 0

    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: null,
      activities: {
        findOwnedAny: async (id, teacherId) => (id === QUIZ_ID && teacherId === OWNER_ID ? makeRawRow() : null),
        countByTeacher: async () => count,
        folderOwnedByTeacher: async () => true,
      },
    })

    expect(((await rejection(convert(OTHER_ID, QUIZ_ID, { targetType: 'matching' }))) as AppError).status).toBe(404)
    expect(((await rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'quiz' }))) as AppError).status).toBe(400)
    expect(((await rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'rankorder' }))) as AppError).status).toBe(400)
    expect(((await rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'combo' }))) as AppError).status).toBe(400)

    count = MAX_QUIZZES_PER_TEACHER
    expect(((await rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'matching' }))) as AppError).status).toBe(409)
    expect(creators.createMatching).not.toHaveBeenCalled()
  })

  it('convertQuiz: создаёт скрытую копию (isPublic=false), переносит folderId и сбрасывает настройки для flippairs', async () => {
    const creators = makeCopyCreators()
    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: null,
      activities: {
        findOwnedAny: async () => makeRawRow({ folderId: FOLDER_ID }),
        countByTeacher: async () => 5,
        folderOwnedByTeacher: async () => true,
      },
    })

    const res = await convert(OWNER_ID, QUIZ_ID, { targetType: 'flippairs' })
    expect(res).toEqual({ quizId: 'copy-flippairs', type: 'flippairs' })
    expect(creators.createFlipPairs).toHaveBeenCalledTimes(1)
    const [, input, options] = creators.createFlipPairs.mock.calls[0]!
    expect(options).toEqual({ isPublic: false, folderId: FOLDER_ID })
    expect(input.showAnswers).toBe(false)
    expect(input.gradingScale).toBeNull()
  })

  it('POST /api/quizzes/:id/convert сохраняет одну скрытую копию в корне, если исходную папку удалили', async () => {
    const copyId = '00000000-0000-4000-8000-000000000011'
    const source = makeRawRow({ folderId: FOLDER_ID })
    const saved: Prisma.QuizUncheckedCreateInput[] = []
    const create = vi.fn(async ({ data }: { data: Prisma.QuizUncheckedCreateInput }) => {
      if (data.folderId) {
        throw new Prisma.PrismaClientKnownRequestError('Folder reference no longer exists', {
          code: 'P2003', clientVersion: 'test',
        })
      }
      saved.push(data)
      return { ...data, id: copyId, customGradingScale: null, updatedAt: UPDATED_AT }
    })
    const folderCount = vi.fn(async () => 0)
    const prisma = {
      quiz: {
        findFirst: vi.fn(async () => source),
        count: async () => 1 + saved.length,
        create,
      },
      folder: { count: folderCount },
      libraryGroup: { count: async () => 1 },
    } as unknown as PrismaClient
    const app = createTestApp({ prisma })
    const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })

    const response = await app.request(`/api/quizzes/${QUIZ_ID}/convert`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await tokens.signAccessToken(OWNER_ID)}`,
        origin: TEST_WEB_ORIGIN,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ targetType: 'matching' }),
    }, fromIp())

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ quizId: copyId, type: 'matching' })
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[0]?.[0].data.folderId).toBe(FOLDER_ID)
    expect(folderCount).toHaveBeenCalledExactlyOnceWith({ where: { id: FOLDER_ID, teacherId: OWNER_ID } })
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ isPublic: false, folderId: undefined, teacherId: OWNER_ID })
  })

  it('повтор без исчезнувшей папки не переносит изображения второй раз', async () => {
    const creators = makeCopyCreators()
    const fake = makeFakeCopier()
    const folderOwnedByTeacher = vi.fn(async () => false)
    creators.createShortAnswer.mockRejectedValueOnce(new UnauthorizedError())
    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: fake.copier,
      activities: {
        findOwnedAny: async () => makeRawRow({ folderId: FOLDER_ID, questions: QUESTIONS_WITH_IMAGES }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher,
      },
    })

    expect(await convert(OWNER_ID, QUIZ_ID, { targetType: 'shortanswer' })).toEqual({
      quizId: 'copy-shortanswer', type: 'shortanswer',
    })
    expect(creators.createShortAnswer).toHaveBeenCalledTimes(2)
    const first = creators.createShortAnswer.mock.calls[0]
    const second = creators.createShortAnswer.mock.calls[1]
    expect(first?.[2]).toEqual({ isPublic: false, folderId: FOLDER_ID })
    expect(second).toEqual([OWNER_ID, first?.[1], { isPublic: false }])
    expect(fake.copies.map((copy) => copy.from)).toEqual([IMG_1, IMG_2])
    expect(fake.rows).toHaveLength(2)
    expect(fake.deletedRows).toEqual([])
    expect(fake.removedFiles).toEqual([])
  })

  it.each([
    { label: 'папка на месте', failure: new UnauthorizedError(), stillOwned: true, checks: 1 },
    { label: 'другая ошибка сохранения', failure: new AppError(503, 'Unavailable'), stillOwned: false, checks: 0 },
  ])('не повторяет создание: $label', async ({ failure, stillOwned, checks }) => {
    const creators = makeCopyCreators()
    const folderOwnedByTeacher = vi.fn(async () => stillOwned)
    creators.createMatching.mockRejectedValueOnce(failure)
    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: null,
      activities: {
        findOwnedAny: async () => makeRawRow({ folderId: FOLDER_ID }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher,
      },
    })

    await expect(convert(OWNER_ID, QUIZ_ID, { targetType: 'matching' })).rejects.toBe(failure)
    expect(creators.createMatching).toHaveBeenCalledOnce()
    expect(folderOwnedByTeacher).toHaveBeenCalledTimes(checks)
  })

  it('если повтор без папки не авторизован, возвращает отказ без дальнейших попыток', async () => {
    const creators = makeCopyCreators()
    const failure = new UnauthorizedError()
    creators.createMatching.mockRejectedValue(failure)
    const folderOwnedByTeacher = vi.fn(async () => false)
    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: null,
      activities: {
        findOwnedAny: async () => makeRawRow({ folderId: FOLDER_ID }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher,
      },
    })

    await expect(convert(OWNER_ID, QUIZ_ID, { targetType: 'matching' })).rejects.toBe(failure)
    expect(creators.createMatching).toHaveBeenCalledTimes(2)
    expect(folderOwnedByTeacher).toHaveBeenCalledOnce()
  })

  it('convertQuiz с картинками: 503 при imageCopier=null, глубокое копирование при наличии imageCopier', async () => {
    const creators = makeCopyCreators()
    const convertWithoutStorage = makeConvertQuiz({
      ...creators,
      imageCopier: null,
      activities: {
        findOwnedAny: async () => makeRawRow({ questions: QUESTIONS_WITH_IMAGES }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher: async () => true,
      },
    })

    const err = await rejection(convertWithoutStorage(OWNER_ID, QUIZ_ID, { targetType: 'shortanswer' }))
    expect(err).toBeInstanceOf(AppError)
    expect((err as AppError).status).toBe(503)
    expect(creators.createShortAnswer).not.toHaveBeenCalled()

    // С работающим imageCopier: новые UUID, copyFile → createRow, isPublic: false
    const fake = makeFakeCopier()
    const generated = [randomUUID(), randomUUID()]
    let idx = 0
    const convertWithStorage = makeConvertQuiz({
      ...creators,
      imageCopier: fake.copier,
      generateId: () => generated[idx++]!,
      activities: {
        findOwnedAny: async () => makeRawRow({ questions: QUESTIONS_WITH_IMAGES }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher: async () => true,
      },
    })

    const created = await convertWithStorage(OWNER_ID, QUIZ_ID, { targetType: 'shortanswer' })
    expect(created).toEqual({ quizId: 'copy-shortanswer', type: 'shortanswer' })
    expect(fake.copies).toEqual([
      { from: IMG_1, to: generated[0] },
      { from: IMG_2, to: generated[1] },
    ])
    expect(fake.rows).toEqual([
      { id: generated[0], teacherId: OWNER_ID },
      { id: generated[1], teacherId: OWNER_ID },
    ])
    const [, shortInput] = creators.createShortAnswer.mock.calls[0]!
    expect(shortInput.questions.map((q) => q.imageId)).toEqual([generated[0], generated[1], null])
  })

  it('convertQuiz: откат (deleteRows раньше removeFiles) при ошибке создания задания', async () => {
    const creators = makeCopyCreators()
    const failure = new AppError(409, 'Quiz limit reached')
    creators.createShortAnswer.mockRejectedValueOnce(failure)
    const fake = makeFakeCopier()
    const generated = [randomUUID(), randomUUID()]
    let idx = 0

    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: fake.copier,
      generateId: () => generated[idx++]!,
      activities: {
        findOwnedAny: async () => makeRawRow({ questions: QUESTIONS_WITH_IMAGES }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher: async () => true,
      },
    })

    expect(await rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'shortanswer' }))).toBe(failure)
    expect(fake.log.indexOf('deleteRows')).toBeGreaterThan(-1)
    expect(fake.log.indexOf('deleteRows')).toBeLessThan(fake.log.indexOf('removeFiles'))
    expect(fake.deletedRows).toEqual(generated)
    expect(fake.removedFiles).toEqual(generated)
  })

  it('convertQuiz: при ошибке S3 (ExternalServiceError) в copyFile выполняется откат и возвращается 503 AppError', async () => {
    const creators = makeCopyCreators()
    const fake = makeFakeCopier({ failCopyOn: (from) => from === IMG_2 })
    const generated = [randomUUID(), randomUUID()]
    let idx = 0

    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: fake.copier,
      generateId: () => generated[idx++]!,
      activities: {
        findOwnedAny: async () => makeRawRow({ questions: QUESTIONS_WITH_IMAGES }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher: async () => true,
      },
    })

    const err = await rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'shortanswer' }))
    expect(creators.createShortAnswer).not.toHaveBeenCalled()
    expect(fake.deletedRows).toEqual(generated)
    expect(fake.removedFiles).toEqual(generated)
    expect(fake.log.indexOf('deleteRows')).toBeLessThan(fake.log.indexOf('removeFiles'))
    expect(err).toBeInstanceOf(AppError)
    expect((err as AppError).status).toBe(503)
  })

  it('convertQuiz: при ошибке S3 откат ждёт завершения начатых воркеров и не начинает новые копирования', async () => {
    const IMG_3 = '33333333-3333-4333-8333-333333333333'
    const IMG_4 = '44444444-4444-4444-8444-444444444444'
    const IMG_5 = '55555555-5555-4555-8555-555555555555'
    const fiveImgQuestions: QuizQuestion[] = [IMG_1, IMG_2, IMG_3, IMG_4, IMG_5].map((imageId, i) => ({
      text: `Вопрос ${i + 1}`,
      imageId,
      options: [
        { text: `слово${i + 1}`, isCorrect: true, imageId: null },
        { text: `другое${i + 1}`, isCorrect: false, imageId: null },
      ],
    }))
    const creators = makeCopyCreators()
    const events: string[] = []
    let resolveImg1!: () => void
    const img1Pending = new Promise<void>((resolve) => {
      resolveImg1 = resolve
    })
    const copier: ActivityImageCopier = {
      async copyFile(from) {
        events.push(`copyStart:${from}`)
        if (from === IMG_1) {
          await img1Pending
          events.push(`copyEnd:${from}`)
          return
        }
        if (from === IMG_2) {
          events.push(`copyFail:${from}`)
          throw new ExternalServiceError('s3', 502)
        }
        events.push(`copyEnd:${from}`)
      },
      async createRow(to) {
        events.push(`createRow:${to}`)
        return true
      },
      async deleteRows() {
        events.push('deleteRows')
      },
      async removeFiles() {
        events.push('removeFiles')
      },
    }
    const generated = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()]
    let idx = 0
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const convert = makeConvertQuiz({
      ...creators,
      imageCopier: copier,
      generateId: () => generated[idx++]!,
      activities: {
        findOwnedAny: async () => makeRawRow({ questions: fiveImgQuestions }),
        countByTeacher: async () => 0,
        folderOwnedByTeacher: async () => true,
      },
    })

    const promise = rejection(convert(OWNER_ID, QUIZ_ID, { targetType: 'shortanswer' }))
    // Дожидаемся, пока остальные воркеры стартуют и IMG_2 упадёт; чистка ещё НЕ должна начаться
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(events).toContain(`copyFail:${IMG_2}`)
    expect(events).not.toContain('deleteRows')
    expect(events).not.toContain(`copyStart:${IMG_5}`)

    resolveImg1()
    const err = await promise
    expect(err).toBeInstanceOf(AppError)
    expect((err as AppError).status).toBe(503)
    expect(events).not.toContain(`copyStart:${IMG_5}`)
    const deleteIdx = events.indexOf('deleteRows')
    const img1RowIdx = events.indexOf(`createRow:${generated[0]}`)
    expect(img1RowIdx).toBeGreaterThan(-1)
    expect(deleteIdx).toBeGreaterThan(img1RowIdx)
    expect(events.indexOf('removeFiles')).toBeGreaterThan(deleteIdx)
  })

  it('getPlayActivity при переключении шаблона не возвращает правильные ответы в ответе API', async () => {
    const raw = makeRawRow()
    const resolver = makePlayActivityResolver({
      repository: { findAnyByShareToken: async () => raw },
      allowSwitch: false,
    })
    const getPlay = makeGetPlayActivity({
      resolver,
      imageUrl: (id) => `https://cdn.example/${id}.webp`,
      shuffle: <T>(items: readonly T[]) => [...items],
    })

    const shortRes = await getPlay(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'shortanswer' })
    expect(shortRes.type).toBe('shortanswer')
    expect(JSON.stringify(shortRes)).not.toContain('"answers"')

    const crosswordRes = await getPlay(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'crossword' })
    expect(crosswordRes.type).toBe('crossword')
    expect(JSON.stringify(crosswordRes)).not.toContain('"word"')
    if (crosswordRes.type === 'crossword') {
      for (const item of crosswordRes.words) {
        expect('word' in item).toBe(false)
      }
    }

    const wordSearchRes = await getPlay(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'wordsearch' })
    expect(wordSearchRes.type).toBe('wordsearch')
    expect(JSON.stringify(wordSearchRes)).not.toContain('"words"')

    const missingRes = await getPlay(SHARE_TOKEN, { requesterTeacherId: OWNER_ID, template: 'missingletters' })
    expect(missingRes.type).toBe('missingletters')
    expect(JSON.stringify(missingRes)).not.toContain('"answer"')
    expect(JSON.stringify(missingRes)).not.toContain('"gaps"')
  })
})

describe('makeTakeLibraryQuiz с опциональным targetType', () => {
  function makeLibraryCopyRow(overrides: Partial<LibraryQuizCopyRow> = {}): LibraryQuizCopyRow {
    return {
      id: QUIZ_ID,
      teacherId: OWNER_ID,
      type: 'quiz',
      title: 'Библиотечные слова',
      showAnswers: true,
      shuffleQuestions: false,
      gradingScale: 'five',
      customGradingScale: null,
      groupSlug: 'other',
      timerMode: 'none',
      timeLimitSeconds: null,
      introTheme: 'nataskium-night',
      questions: SAMPLE_QUESTIONS,
      updatedAt: UPDATED_AT,
      ...overrides,
    }
  }

  it('без targetType и с targetType === row.type копирует в исходном типе; с другим targetType конвертирует в скрытую копию', async () => {
    const creators = makeCopyCreators()
    const take = makeTakeLibraryQuiz({
      library: { findForCopy: async () => makeLibraryCopyRow() } as unknown as LibraryRepository,
      countQuizzes: async () => 0,
      imageCopier: null,
      ...creators,
      createPuzzle: vi.fn(async () => ({ id: 'copy-puzzle' })),
      createRankOrder: vi.fn(async () => ({ id: 'copy-rankorder' })),
      createCombo: vi.fn(async () => ({ id: 'copy-combo' })),
    })

    expect(await take(OTHER_ID, 42)).toEqual({ quizId: 'copy-quiz', type: 'quiz' })
    expect(await take(OTHER_ID, 42, 'quiz')).toEqual({ quizId: 'copy-quiz', type: 'quiz' })
    expect(creators.createQuiz).toHaveBeenCalledTimes(2)

    expect(await take(OTHER_ID, 42, 'matching')).toEqual({ quizId: 'copy-matching', type: 'matching' })
    expect(creators.createMatching).toHaveBeenCalledTimes(1)
    expect(creators.createMatching.mock.calls[0]![2]).toEqual({ isPublic: false })
  })

  it('с несовместимым targetType возвращает 400, при достижении лимита 100 — 409', async () => {
    const creators = makeCopyCreators()
    let count = 0
    const take = makeTakeLibraryQuiz({
      library: { findForCopy: async () => makeLibraryCopyRow() } as unknown as LibraryRepository,
      countQuizzes: async () => count,
      imageCopier: null,
      ...creators,
      createPuzzle: vi.fn(async () => ({ id: 'copy-puzzle' })),
      createRankOrder: vi.fn(async () => ({ id: 'copy-rankorder' })),
      createCombo: vi.fn(async () => ({ id: 'copy-combo' })),
    })

    expect(((await rejection(take(OTHER_ID, 42, 'rankorder'))) as AppError).status).toBe(400)

    count = MAX_QUIZZES_PER_TEACHER
    expect(((await rejection(take(OTHER_ID, 42, 'matching'))) as AppError).status).toBe(409)
    expect(creators.createMatching).not.toHaveBeenCalled()
  })
})
