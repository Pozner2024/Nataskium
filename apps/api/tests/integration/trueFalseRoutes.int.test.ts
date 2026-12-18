import { randomBytes, randomUUID } from 'node:crypto'
import { MAX_ACTIVITIES_PER_TEACHER, type TrueFalseInput, apiErrorResponseSchema, quizListResponseSchema, trueFalseResponseSchema } from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag, fixtureActivityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll, nextTestJoinCode } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const BASE = '/api/true-false'
const SHARE_TOKEN_BYTES = 16
const INPUT: TrueFalseInput = {
  title: 'Факты',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  items: [
    { statement: 'Земля круглая', answer: true },
    { statement: 'Солнце холодное', answer: false },
    { statement: 'Вода мокрая', answer: true },
  ],
}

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

async function patchActivity(path: string, teacherId: string, body: unknown) {
  const etag = activityEtag(await request('GET', path, { teacherId }))
  return request('PATCH', path, { teacherId, body, ifMatch: etag })
}

async function createTrueFalse(teacherId: string, input: unknown = INPUT) {
  const response = await request('POST', BASE, { teacherId, body: input })
  expect(response.status).toBe(201)
  return trueFalseResponseSchema.parse(await response.json()).trueFalse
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

describe('/api/true-false', () => {
  it('без токена — 401 на всех маршрутах', async () => {
    const id = randomUUID()
    for (const [method, path, body] of [
      ['POST', BASE, INPUT],
      ['GET', `${BASE}/${id}`, undefined],
      ['PATCH', `${BASE}/${id}`, INPUT],
      ['DELETE', `${BASE}/${id}`, undefined],
    ] as const) {
      expect((await request(method, path, { body })).status).toBe(401)
    }
  })

  it('создание и чтение: GET возвращает утверждения с answer, без служебных полей', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createTrueFalse(teacher.id)
    expect(created).toMatchObject({ title: INPUT.title, items: INPUT.items, timer: INPUT.timer, introTheme: INPUT.introTheme, group: 'other' })

    const response = await request('GET', `${BASE}/${created.id}`, { teacherId: teacher.id })
    expect(response.status).toBe(200)
    const body = (await response.json()) as { trueFalse: Record<string, unknown> }
    expect(trueFalseResponseSchema.parse(body).trueFalse).toEqual(created)
    expect(Object.keys(body.trueFalse).sort()).toEqual(['customGradingScale', 'gradingScale', 'group', 'id', 'introTheme', 'items', 'joinCode', 'shareToken', 'showAnswers', 'shuffleQuestions', 'timer', 'title', 'updatedAt'])
    const stored = await prisma.quiz.findUniqueOrThrow({ where: { id: created.id } })
    expect(stored).toMatchObject({ type: 'truefalse', isPublic: true })
    expect(body.trueFalse.updatedAt).toBe(stored.updatedAt.toISOString())
  })

  it('визуальный стиль: сохраняется в базе и меняется PATCH; без поля — стиль по умолчанию; неизвестный — 400', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createTrueFalse(teacher.id, { ...INPUT, introTheme: 'nataskium-day' })
    expect(created.introTheme).toBe('nataskium-day')
    expect(await prisma.quiz.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ introTheme: 'nataskium-day' })

    const patched = await patchActivity(`${BASE}/${created.id}`, teacher.id, { ...INPUT, introTheme: 'nataskium-night' })
    expect(trueFalseResponseSchema.parse(await patched.json()).trueFalse.introTheme).toBe('nataskium-night')

    const withoutTheme: Partial<typeof INPUT> = { ...INPUT }
    delete withoutTheme.introTheme
    expect((await createTrueFalse(teacher.id, withoutTheme)).introTheme).toBe('nataskium-night')
    const before = await prisma.quiz.count()
    for (const introTheme of ['neon', 'Nataskium-Day', '', null]) {
      expect((await request('POST', BASE, { teacherId: teacher.id, body: { ...INPUT, introTheme } })).status).toBe(400)
    }
    expect(await prisma.quiz.count()).toBe(before)
  })

  it('изменение и удаление', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createTrueFalse(teacher.id)
    const changed = { ...INPUT, title: 'Новое', items: INPUT.items.slice(0, 2) }

    const patched = await patchActivity(`${BASE}/${created.id}`, teacher.id, changed)
    expect(patched.status).toBe(200)
    expect(trueFalseResponseSchema.parse(await patched.json()).trueFalse).toMatchObject({ id: created.id, title: 'Новое', items: changed.items })

    expect((await request('DELETE', `${BASE}/${created.id}`, { teacherId: teacher.id })).status).toBe(204)
    expect((await request('GET', `${BASE}/${created.id}`, { teacherId: teacher.id })).status).toBe(404)
  })

  it('400: одно утверждение — путь items', async () => {
    const teacher = await createTeacher(prisma)

    const response = await request('POST', BASE, { teacherId: teacher.id, body: { ...INPUT, items: [INPUT.items[0]] } })

    expect(response.status).toBe(400)
    const body = (await response.json()) as { issues?: { path: string[] }[] }
    expect((body.issues ?? []).map((issue) => issue.path.join('.'))).toEqual(['items'])
    expect(await prisma.quiz.count()).toBe(0)
  })

  it(`409: лимит ${MAX_ACTIVITIES_PER_TEACHER} общий с заданиями других типов, удалённые не считаются`, async () => {
    const teacher = await createTeacher(prisma)
    const matching = (deletedAt: Date | null = null) => ({
      teacherId: teacher.id,
      type: 'matching',
      title: 'Другое',
      shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'),
      joinCode: nextTestJoinCode(),
      questions: [{ term: 'кот', definition: 'мяукает' }, { term: 'пёс', definition: 'лает' }],
      deletedAt,
    })
    await prisma.quiz.createMany({ data: Array.from({ length: MAX_ACTIVITIES_PER_TEACHER }, () => matching()) })
    await prisma.quiz.createMany({ data: [matching(new Date())] })

    const over = await request('POST', BASE, { teacherId: teacher.id, body: INPUT })

    expect(over.status).toBe(409)
    expect(await prisma.quiz.count({ where: { teacherId: teacher.id, deletedAt: null } })).toBe(MAX_ACTIVITIES_PER_TEACHER)
  })

  it('GET /api/quizzes содержит задание с type truefalse и questionCount по числу утверждений', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createTrueFalse(teacher.id)

    const { quizzes } = quizListResponseSchema.parse(await (await request('GET', '/api/quizzes', { teacherId: teacher.id })).json())

    expect(quizzes).toEqual([
      {
        id: created.id,
        joinCode: created.joinCode,
        folderId: null,
        publicNumber: expect.any(Number),
        type: 'truefalse',
        title: INPUT.title,
        questionCount: INPUT.items.length,
        gradingScale: 'five',
        shareToken: created.shareToken,
        introTheme: 'nataskium-night',
        thumbnail: { type: 'truefalse', statement: 'Земля круглая' },
      },
    ])
  })

  it('404 одинаковый: невалидный id, несуществующий, чужой и id викторины', async () => {
    const owner = await createTeacher(prisma)
    const stranger = await createTeacher(prisma)
    const own = await createTrueFalse(owner.id)
    const quiz = await prisma.quiz.create({
      data: { teacherId: owner.id, title: 'Викторина', shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'), joinCode: nextTestJoinCode(), questions: [] },
    })
    const missing = randomUUID()
    const ownEtag = activityEtag(await request('GET', `${BASE}/${own.id}`, { teacherId: owner.id }))
    const cases = [
      [owner.id, 'not-a-uuid', undefined],
      [owner.id, missing, fixtureActivityEtag(missing, new Date(0))],
      [stranger.id, own.id, ownEtag],
      [owner.id, quiz.id, fixtureActivityEtag(quiz.id, quiz.updatedAt)],
    ] as const

    for (const [teacherId, id, etag] of cases) {
      for (const [method, body] of [['GET', undefined], ['PATCH', INPUT], ['DELETE', undefined]] as const) {
        const response = await request(method, `${BASE}/${id}`, { teacherId, body, ifMatch: method === 'PATCH' ? etag : undefined })
        expect(response.status, `${method} ${id}`).toBe(404)
        expect(apiErrorResponseSchema.parse(await response.json()).error).toBe('True/false activity not found')
      }
    }
    expect(await prisma.quiz.findUniqueOrThrow({ where: { id: own.id } })).toMatchObject({ title: INPUT.title, deletedAt: null })
  })
})
