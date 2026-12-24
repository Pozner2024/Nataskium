import { randomBytes, randomUUID } from 'node:crypto'
import {
  type AnagramInput,
  type ComboInput,
  type CrosswordInput,
  type FlipPairsInput,
  type GroupSortInput,
  MAX_ACTIVITIES_PER_TEACHER,
  type MissingLettersInput,
  type RankOrderInput,
  type ShortAnswerInput,
  type WordSearchInput,
  anagramResponseSchema,
  apiErrorResponseSchema,
  comboResponseSchema,
  crosswordResponseSchema,
  flipPairsResponseSchema,
  groupSortResponseSchema,
  missingLettersResponseSchema,
  rankOrderResponseSchema,
  shortAnswerResponseSchema,
  wordSearchResponseSchema,
} from '@nataskium/shared/schemas'
import { generateWordSearchLayout } from '@nataskium/shared/word-search'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag, fixtureActivityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, nextTestJoinCode, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const SHARE_TOKEN_BYTES = 16

const SETTINGS = {
  title: 'Слова',
  showAnswers: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'limit', seconds: 60 },
  introTheme: 'nataskium-day',
} as const
const ANAGRAM: AnagramInput = {
  ...SETTINGS,
  shuffleQuestions: true,
  items: [{ word: 'Париж', hint: 'Столица' }, { word: 'Сена', hint: 'Река' }],
}
const CROSSWORD: CrosswordInput = {
  ...SETTINGS,
  content: {
    width: 3,
    height: 3,
    words: [
      { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
      { word: 'Ток', clue: 'Электричество', row: 0, col: 2, direction: 'down' },
      { word: 'Сок', clue: 'Напиток', row: 2, col: 0, direction: 'across' },
    ],
  },
}
const GROUP_SORT: GroupSortInput = {
  ...SETTINGS,
  groups: [{ name: 'Фрукты', items: ['Яблоко', 'Груша'] }, { name: 'Овощи', items: ['Морковь', 'Огурец'] }],
}
const layout = generateWordSearchLayout(['Кот', 'Лес', 'Дом'], { allowDiagonals: false }, 1)
if (!layout.ok) throw new Error('Не удалось создать сетку для теста')
const { width, height, grid, words, allowDiagonals } = layout
const WORD_SEARCH: WordSearchInput = { ...SETTINGS, content: { width, height, grid, words, allowDiagonals } }
const FLIP_PAIRS: FlipPairsInput = {
  title: SETTINGS.title,
  group: SETTINGS.group,
  timer: SETTINGS.timer,
  introTheme: SETTINGS.introTheme,
  showAnswers: false,
  gradingScale: null,
  cards: [{ text: 'Кот', imageId: null }, { text: 'Пёс', imageId: null }],
}
const RANK_ORDER: RankOrderInput = {
  ...SETTINGS,
  prompt: 'От Солнца',
  startLabel: 'Ближе',
  endLabel: 'Дальше',
  items: ['Меркурий', 'Венера', 'Земля'].map((text) => ({ text, imageId: null })),
}
const SHORT_ANSWER: ShortAnswerInput = {
  ...SETTINGS,
  shuffleQuestions: true,
  questions: [{ text: 'Столица Франции?', imageId: null, answers: ['Париж'] }],
}
const MISSING_LETTERS: MissingLettersInput = {
  ...SETTINGS,
  shuffleQuestions: true,
  content: {
    format: 'words',
    answerMode: 'choices',
    items: [
      { word: 'молоко', hint: 'Напиток', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
      { word: 'корова', hint: 'Животное', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
    ],
  },
}
const COMBO: ComboInput = {
  ...SETTINGS,
  shuffleQuestions: true,
  blocks: [
    { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } },
    { kind: 'anagram', item: { word: 'Париж', hint: 'Столица' } },
  ],
}
const COMMON_KEYS = [
  'createdAt', 'customGradingScale', 'gradingScale', 'group', 'id', 'introTheme', 'joinCode', 'shareToken', 'showAnswers',
  'timer', 'title', 'updatedAt',
]

const CASES = [
  {
    kind: 'anagram',
    base: '/api/anagram',
    input: ANAGRAM,
    schema: anagramResponseSchema,
    notFound: 'Anagram activity not found',
    limitReached: 'Activity limit reached',
    responseKeys: [...COMMON_KEYS, 'items', 'shuffleQuestions'].sort(),
    other: { base: '/api/crossword', input: CROSSWORD },
  },
  {
    kind: 'crossword',
    base: '/api/crossword',
    input: CROSSWORD,
    schema: crosswordResponseSchema,
    notFound: 'Crossword not found',
    limitReached: 'Activity limit reached',
    responseKeys: [...COMMON_KEYS, 'content'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
  {
    kind: 'groupsort',
    base: '/api/group-sort',
    input: GROUP_SORT,
    schema: groupSortResponseSchema,
    notFound: 'Group sort activity not found',
    limitReached: 'Activity limit reached',
    responseKeys: [...COMMON_KEYS, 'groups'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
  {
    kind: 'wordsearch',
    base: '/api/word-search',
    input: WORD_SEARCH,
    schema: wordSearchResponseSchema,
    notFound: 'Word search not found',
    limitReached: 'Activity limit reached',
    responseKeys: [...COMMON_KEYS, 'content'].sort(),
    other: { base: '/api/crossword', input: CROSSWORD },
  },
  {
    kind: 'flippairs',
    base: '/api/flip-pairs',
    input: FLIP_PAIRS,
    schema: flipPairsResponseSchema,
    notFound: 'Activity not found',
    limitReached: 'Quiz limit reached',
    responseKeys: [...COMMON_KEYS.filter((key) => key !== 'customGradingScale'), 'cards'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
  {
    kind: 'rankorder',
    base: '/api/rank-order',
    input: RANK_ORDER,
    schema: rankOrderResponseSchema,
    notFound: 'Activity not found',
    limitReached: 'Quiz limit reached',
    responseKeys: [...COMMON_KEYS, 'endLabel', 'items', 'prompt', 'startLabel'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
  {
    kind: 'shortanswer',
    base: '/api/short-answer',
    input: SHORT_ANSWER,
    schema: shortAnswerResponseSchema,
    notFound: 'Activity not found',
    limitReached: 'Quiz limit reached',
    responseKeys: [...COMMON_KEYS, 'questions', 'shuffleQuestions'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
  {
    kind: 'missingletters',
    base: '/api/missing-letters',
    input: MISSING_LETTERS,
    schema: missingLettersResponseSchema,
    notFound: 'Activity not found',
    limitReached: 'Quiz limit reached',
    responseKeys: [...COMMON_KEYS, 'content', 'shuffleQuestions'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
  {
    kind: 'combo',
    base: '/api/combo',
    input: COMBO,
    schema: comboResponseSchema,
    notFound: 'Activity not found',
    limitReached: 'Quiz limit reached',
    responseKeys: [...COMMON_KEYS, 'blocks', 'shuffleQuestions'].sort(),
    other: { base: '/api/anagram', input: ANAGRAM },
  },
] as const

let prisma: PrismaClient

// Новое приложение на каждый запрос: счётчики лимитов не копятся между вызовами
async function request(method: string, path: string, options: { body?: unknown; teacherId?: string; ifMatch?: string } = {}) {
  const headers: Record<string, string> = { origin: TEST_WEB_ORIGIN }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.ifMatch !== undefined) headers['if-match'] = options.ifMatch
  if (options.teacherId !== undefined) headers.authorization = `Bearer ${await tokens.signAccessToken(options.teacherId)}`
  const init = { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) }
  return createTestApp({ prisma }).request(path, init, fromIp())
}

async function errorOf(response: Response): Promise<string> {
  return apiErrorResponseSchema.parse(await response.json()).error
}

beforeAll(async () => {
  prisma = await createTestPrisma()
})

beforeEach(async () => {
  await truncateAll(prisma)
})

afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

describe.each(CASES)('Кабинет: $kind', ({ kind, base, input, schema, notFound, limitReached, responseKeys, other }) => {
  async function create(teacherId: string, body: unknown = input, path: string = base) {
    const response = await request('POST', path, { teacherId, body })
    expect(response.status).toBe(201)
    const created = (await response.json()) as Record<string, unknown> & { id: string }
    return { created, etag: activityEtag(response), path: `${path}/${created.id}` }
  }

  const stored = (id: string) => prisma.quiz.findUniqueOrThrow({ where: { id } })

  it('без токена — 401 на всех маршрутах', async () => {
    const id = randomUUID()
    for (const [method, path, body] of [
      ['POST', base, input],
      ['GET', `${base}/${id}`, undefined],
      ['PATCH', `${base}/${id}`, input],
      ['DELETE', `${base}/${id}`, undefined],
    ] as const) {
      expect((await request(method, path, { body })).status, method).toBe(401)
    }
  })

  it('создание и чтение: одинаковое тело, ревизия и запрет кеша, без служебных полей', async () => {
    const teacher = await createTeacher(prisma)
    const response = await request('POST', base, { teacherId: teacher.id, body: input })
    expect(response.status).toBe(201)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    const etag = activityEtag(response)
    const created = (await response.json()) as { id: string; updatedAt: string }
    expect(Object.keys(created).sort()).toEqual(responseKeys)
    expect(created).toMatchObject(input)
    expect(schema.safeParse(created).success).toBe(true)

    const loaded = await request('GET', `${base}/${created.id}`, { teacherId: teacher.id })
    expect(loaded.status).toBe(200)
    expect(activityEtag(loaded)).toBe(etag)
    expect(loaded.headers.get('cache-control')).toBe('private, no-store')
    expect(await loaded.json()).toEqual(created)

    const row = await stored(created.id)
    expect(row).toMatchObject({ type: kind, teacherId: teacher.id, isPublic: true, customGradingScale: null, timerMode: 'limit', timeLimitSeconds: 60 })
    expect(created.updatedAt).toBe(row.updatedAt.toISOString())
  })

  it('PATCH: с ревизией — 200, без неё — 428, с устаревшей — 412 и данные целы', async () => {
    const teacher = await createTeacher(prisma)
    const { created, etag, path } = await create(teacher.id)

    const patched = await request('PATCH', path, { teacherId: teacher.id, body: { ...input, title: 'Новое' }, ifMatch: etag })
    expect(patched.status).toBe(200)
    expect(await patched.json()).toMatchObject({ ...input, id: created.id, title: 'Новое' })

    const late = { ...input, title: 'Опоздавшее' }
    expect((await request('PATCH', path, { teacherId: teacher.id, body: late })).status).toBe(428)
    expect((await request('PATCH', path, { teacherId: teacher.id, body: late, ifMatch: etag })).status).toBe(412)
    expect((await stored(created.id)).title).toBe('Новое')
  })

  it('PATCH без hiddenFromLibrary не публикует скрытое задание', async () => {
    const teacher = await createTeacher(prisma)
    const { created, etag, path } = await create(teacher.id, { ...input, hiddenFromLibrary: true })
    expect(created.hiddenFromLibrary).toBe(true)

    const patched = await request('PATCH', path, { teacherId: teacher.id, body: input, ifMatch: etag })

    expect(patched.status).toBe(200)
    expect(await patched.json()).toMatchObject({ hiddenFromLibrary: true })
    expect((await stored(created.id)).isPublic).toBe(false)
  })

  it.skipIf(kind === 'flippairs')('собственная шкала сохраняется и сбрасывается', async () => {
    const teacher = await createTeacher(prisma)
    const customGradingScale = [{ minPercent: 0, label: 'Ещё раз' }, { minPercent: 60, label: 'Молодец' }]
    const { created, etag, path } = await create(teacher.id, { ...input, gradingScale: 'custom', customGradingScale })
    const loaded = (await (await request('GET', path, { teacherId: teacher.id })).json()) as Record<string, unknown>
    expect(loaded).toMatchObject({ gradingScale: 'custom' })
    expect(loaded.customGradingScale).toEqual(created.customGradingScale)
    expect(loaded.customGradingScale).toEqual(expect.arrayContaining(customGradingScale))

    expect((await request('PATCH', path, { teacherId: teacher.id, body: input, ifMatch: etag })).status).toBe(200)
    expect((await stored(created.id)).customGradingScale).toBeNull()
  })

  it('удаление переносит в корзину', async () => {
    const teacher = await createTeacher(prisma)
    const { created, path } = await create(teacher.id)

    expect((await request('DELETE', path, { teacherId: teacher.id })).status).toBe(204)

    expect((await request('GET', path, { teacherId: teacher.id })).status).toBe(404)
    expect((await request('DELETE', path, { teacherId: teacher.id })).status).toBe(404)
    expect((await stored(created.id)).deletedAt).not.toBeNull()
  })

  it('404 одинаковый: невалидный id, несуществующий, чужой и другого типа', async () => {
    const owner = await createTeacher(prisma)
    const stranger = await createTeacher(prisma)
    const own = await create(owner.id)
    const foreignType = await create(owner.id, other.input, other.base)
    const missing = randomUUID()
    const before = [await stored(own.created.id), await stored(foreignType.created.id)]
    const cases = [
      [owner.id, 'not-a-uuid', undefined],
      [owner.id, missing, fixtureActivityEtag(missing, new Date(0))],
      [stranger.id, own.created.id, own.etag],
      [owner.id, foreignType.created.id, foreignType.etag],
    ] as const

    for (const [teacherId, id, etag] of cases) {
      for (const [method, body] of [['GET', undefined], ['PATCH', input], ['DELETE', undefined]] as const) {
        const response = await request(method, `${base}/${id}`, { teacherId, body, ifMatch: method === 'PATCH' ? etag : undefined })
        expect(response.status, `${method} ${id}`).toBe(404)
        expect(await errorOf(response)).toBe(notFound)
      }
    }
    expect([await stored(own.created.id), await stored(foreignType.created.id)]).toEqual(before)
  })

  it('неизвестный раздел — 400 при создании и изменении', async () => {
    const teacher = await createTeacher(prisma)
    const { created, etag, path } = await create(teacher.id)
    const body = { ...input, title: 'Другое', group: 'no-such-group' }
    for (const response of [
      await request('POST', base, { teacherId: teacher.id, body }),
      await request('PATCH', path, { teacherId: teacher.id, body, ifMatch: etag }),
    ]) {
      expect(response.status).toBe(400)
      expect(await errorOf(response)).toBe('Unknown group')
    }
    expect((await stored(created.id)).title).toBe(input.title)
    expect(await prisma.quiz.count()).toBe(1)
  })

  it(`409: лимит ${MAX_ACTIVITIES_PER_TEACHER} общий с другими типами`, async () => {
    const teacher = await createTeacher(prisma)
    await prisma.quiz.createMany({
      data: Array.from({ length: MAX_ACTIVITIES_PER_TEACHER }, () => ({
        teacherId: teacher.id,
        type: 'matching',
        title: 'Другое',
        shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'),
        joinCode: nextTestJoinCode(),
        questions: [{ term: 'кот', definition: 'мяукает' }, { term: 'пёс', definition: 'лает' }],
      })),
    })

    const over = await request('POST', base, { teacherId: teacher.id, body: input })

    expect(over.status).toBe(409)
    expect(await errorOf(over)).toBe(limitReached)
    expect(await prisma.quiz.count()).toBe(MAX_ACTIVITIES_PER_TEACHER)
  })
})
