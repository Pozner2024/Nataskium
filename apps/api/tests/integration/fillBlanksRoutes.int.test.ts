import { randomBytes, randomUUID } from 'node:crypto'
import {
  type FillBlanksInput,
  MAX_ACTIVITIES_PER_TEACHER,
  MAX_BLANK_WORD_LENGTH,
  MAX_FILL_BLANKS,
  MAX_FILL_BLANKS_TEXT_LENGTH,
  apiErrorResponseSchema,
  fillBlanksResponseSchema,
  quizListResponseSchema,
} from '@nataskium/shared/schemas'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import { QUIZ_LIMITS } from '../../src/features/quizzes'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag, fixtureActivityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll, nextTestJoinCode } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const BASE = '/api/fill-blanks'
const SHARE_TOKEN_BYTES = 16
const OVER_100KB_PADDING = 105 * 1024
const INPUT: FillBlanksInput = {
  title: 'Франция',
  showAnswers: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  segments: ['Столица Франции — ', ', а главная река — ', '.'],
  blanks: ['Париж', 'Сена'],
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

async function createFillBlanks(teacherId: string, input: unknown = INPUT) {
  const response = await request('POST', BASE, { teacherId, body: input })
  expect(response.status).toBe(201)
  return fillBlanksResponseSchema.parse(await response.json())
}

beforeAll(async () => {
  prisma = await createTestPrisma()
})

beforeEach(async () => {
  await truncateAll(prisma)
})

afterEach(() => {
  vi.restoreAllMocks()
})

afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

describe('/api/fill-blanks', () => {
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

  it('создание и чтение: плоский контракт с createdAt/updatedAt, без служебных полей', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createFillBlanks(teacher.id)
    expect(created).toMatchObject({
      title: INPUT.title,
      segments: INPUT.segments,
      blanks: INPUT.blanks,
      timer: INPUT.timer,
      introTheme: INPUT.introTheme,
      group: 'other',
    })

    const response = await request('GET', `${BASE}/${created.id}`, { teacherId: teacher.id })
    expect(response.status).toBe(200)
    const body = (await response.json()) as Record<string, unknown>
    expect(fillBlanksResponseSchema.parse(body)).toEqual(created)
    expect(Object.keys(body).sort()).toEqual([
      'blanks',
      'createdAt',
      'customGradingScale',
      'gradingScale',
      'group',
      'id',
      'introTheme',
      'joinCode',
      'segments',
      'shareToken',
      'showAnswers',
      'timer',
      'title',
      'updatedAt',
    ])
    expect(await prisma.quiz.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ type: 'fillblanks', isPublic: true })
  })

  it('сохраняет граничные пробелы и переносы строк в segments', async () => {
    const teacher = await createTeacher(prisma)
    const input = {
      ...INPUT,
      segments: ['Первый абзац\n', ' и ещё ', ' конец.'],
      blanks: ['слово', 'фраза'],
    }
    const created = await createFillBlanks(teacher.id, input)
    expect(created.segments).toEqual(input.segments)
  })

  it('визуальный стиль: сохраняется в базе и меняется PATCH; без поля — стиль по умолчанию; неизвестный — 400', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createFillBlanks(teacher.id, { ...INPUT, introTheme: 'nataskium-day' })
    expect(created.introTheme).toBe('nataskium-day')
    expect(await prisma.quiz.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ introTheme: 'nataskium-day' })

    const patched = await patchActivity(`${BASE}/${created.id}`, teacher.id, { ...INPUT, introTheme: 'nataskium-night' })
    expect(fillBlanksResponseSchema.parse(await patched.json()).introTheme).toBe('nataskium-night')

    const withoutTheme: Partial<typeof INPUT> = { ...INPUT }
    delete withoutTheme.introTheme
    expect((await createFillBlanks(teacher.id, withoutTheme)).introTheme).toBe('nataskium-night')
    const before = await prisma.quiz.count()
    for (const introTheme of ['neon', 'Nataskium-Day', '', null]) {
      expect((await request('POST', BASE, { teacherId: teacher.id, body: { ...INPUT, introTheme } })).status).toBe(400)
    }
    expect(await prisma.quiz.count()).toBe(before)
  })

  it('изменение и удаление', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createFillBlanks(teacher.id)
    const changed = {
      ...INPUT,
      title: 'Новое',
      segments: ['Раз ', ', два ', ', три ', '.'],
      blanks: ['А', 'Б', 'В'],
    }

    const patched = await patchActivity(`${BASE}/${created.id}`, teacher.id, changed)
    expect(patched.status).toBe(200)
    expect(fillBlanksResponseSchema.parse(await patched.json())).toMatchObject({
      id: created.id,
      title: 'Новое',
      segments: changed.segments,
      blanks: changed.blanks,
    })

    expect((await request('DELETE', `${BASE}/${created.id}`, { teacherId: teacher.id })).status).toBe(204)
    expect((await request('GET', `${BASE}/${created.id}`, { teacherId: teacher.id })).status).toBe(404)
  })

  it('400: 1 пропуск, >20 пропусков, дубли слов, длина слова/текста, небезопасные символы и лишние поля', async () => {
    const teacher = await createTeacher(prisma)
    const tooManyBlanks = Array.from({ length: MAX_FILL_BLANKS + 1 }, (_, i) => `w${i}`)
    const tooManySegments = Array.from({ length: MAX_FILL_BLANKS + 2 }, () => ' s ')

    const invalidInputs: unknown[] = [
      { ...INPUT, segments: ['a ', ' b'], blanks: ['одно'] },
      { ...INPUT, segments: tooManySegments, blanks: tooManyBlanks },
      { ...INPUT, blanks: ['Париж', '  париж '] },
      { ...INPUT, blanks: ['caf\xe9', 'cafe\u0301'] },
      { ...INPUT, blanks: ['а'.repeat(MAX_BLANK_WORD_LENGTH + 1), 'Сена'] },
      { ...INPUT, segments: ['а'.repeat(MAX_FILL_BLANKS_TEXT_LENGTH), ' ', ' '], blanks: ['Париж', 'Сена'] },
      { ...INPUT, segments: ['Текст\u202e', ' ', ' '] },
      { ...INPUT, extra: true },
      { ...INPUT, group: 'missing-group' },
    ]

    for (const body of invalidInputs) {
      expect((await request('POST', BASE, { teacherId: teacher.id, body })).status).toBe(400)
    }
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

  it('401 если учитель удалён при действующем access-токене', async () => {
    const teacher = await createTeacher(prisma)
    const token = await tokens.signAccessToken(teacher.id)
    await prisma.teacher.delete({ where: { id: teacher.id } })

    const response = await createTestApp({ prisma }).request(
      BASE,
      {
        method: 'POST',
        headers: { origin: TEST_WEB_ORIGIN, 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(INPUT),
      },
      fromIp(),
    )
    expect(response.status).toBe(401)
  })

  it('GET /api/quizzes содержит задание с type fillblanks, questionCount по blanks и thumbnail без blanks', async () => {
    const teacher = await createTeacher(prisma)
    const created = await createFillBlanks(teacher.id)

    const raw = await (await request('GET', '/api/quizzes', { teacherId: teacher.id })).text()
    expect(raw).not.toContain('Париж')
    expect(raw).not.toContain('Сена')

    const { quizzes } = quizListResponseSchema.parse(JSON.parse(raw))
    expect(quizzes).toEqual([
      {
        id: created.id,
        joinCode: created.joinCode,
        folderId: null,
        publicNumber: expect.any(Number),
        type: 'fillblanks',
        title: INPUT.title,
        questionCount: INPUT.blanks.length,
        gradingScale: 'five',
        shareToken: created.shareToken,
        introTheme: 'nataskium-night',
        thumbnail: {
          type: 'fillblanks',
          segments: INPUT.segments,
          blankCount: INPUT.blanks.length,
        },
      },
    ])
  })

  it('404 одинаковый: невалидный id, несуществующий, чужой, удалённый и id викторины', async () => {
    const owner = await createTeacher(prisma)
    const stranger = await createTeacher(prisma)
    const own = await createFillBlanks(owner.id)
    const deleted = await createFillBlanks(owner.id)
    const deletedEtag = activityEtag(await request('GET', `${BASE}/${deleted.id}`, { teacherId: owner.id }))
    await prisma.quiz.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } })
    const quiz = await prisma.quiz.create({
      data: { teacherId: owner.id, title: 'Викторина', shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'), joinCode: nextTestJoinCode(), questions: [] },
    })
    const missing = randomUUID()
    const ownEtag = activityEtag(await request('GET', `${BASE}/${own.id}`, { teacherId: owner.id }))
    const cases = [
      [owner.id, 'not-a-uuid', undefined],
      [owner.id, missing, fixtureActivityEtag(missing, new Date(0))],
      [stranger.id, own.id, ownEtag],
      [owner.id, deleted.id, deletedEtag],
      [owner.id, quiz.id, fixtureActivityEtag(quiz.id, quiz.updatedAt)],
    ] as const

    for (const [teacherId, id, etag] of cases) {
      for (const [method, body] of [['GET', undefined], ['PATCH', INPUT], ['DELETE', undefined]] as const) {
        const response = await request(method, `${BASE}/${id}`, { teacherId, body, ifMatch: method === 'PATCH' ? etag : undefined })
        expect(response.status, `${method} ${id}`).toBe(404)
        expect(apiErrorResponseSchema.parse(await response.json()).error).toBe('Fill in the blanks activity not found')
      }
    }
    expect(await prisma.quiz.findUniqueOrThrow({ where: { id: own.id } })).toMatchObject({ title: INPUT.title, deletedAt: null })
  })

  it('413 при теле > 100 КБ и общий лимитер write/create с /api/quizzes', async () => {
    const teacher = await createTeacher(prisma)
    const auth = `Bearer ${await tokens.signAccessToken(teacher.id)}`
    const oversized = JSON.stringify({ ...INPUT, title: 'А'.repeat(OVER_100KB_PADDING) })
    const tooLarge = await createTestApp({ prisma }).request(
      BASE,
      { method: 'POST', headers: { origin: TEST_WEB_ORIGIN, 'content-type': 'application/json', authorization: auth }, body: oversized },
      fromIp(),
    )
    expect(tooLarge.status).toBe(413)

    const app = createTestApp({ prisma })
    for (let i = 0; i < QUIZ_LIMITS.write.max; i++) {
      const res = await app.request(
        '/api/quizzes/not-a-uuid',
        { method: 'DELETE', headers: { origin: TEST_WEB_ORIGIN, authorization: auth } },
        fromIp(),
      )
      expect(res.status).toBe(404)
    }
    const limited = await app.request(
      BASE,
      { method: 'POST', headers: { origin: TEST_WEB_ORIGIN, 'content-type': 'application/json', authorization: auth }, body: JSON.stringify(INPUT) },
      fromIp(),
    )
    expect(limited.status).toBe(429)
  })

  it('рассинхрон данных в БД — 500 без утечки id', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const teacher = await createTeacher(prisma)
    const created = await createFillBlanks(teacher.id)
    await prisma.quiz.update({
      where: { id: created.id },
      data: { questions: { segments: ['a', 'b', 'c'], blanks: ['dup', 'dup'] } },
    })

    const response = await request('GET', `${BASE}/${created.id}`, { teacherId: teacher.id })
    expect(response.status).toBe(500)
    const text = await response.text()
    expect(JSON.parse(text)).toEqual({ error: 'Internal Server Error' })
    expect(text).not.toContain(created.id)
  })
})
