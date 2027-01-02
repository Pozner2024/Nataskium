import { randomBytes } from 'node:crypto'
import {
  playActivityResponseSchema,
  playFillBlanksFinishResponseSchema,
  playFillBlanksResponseSchema,
  playQuizResponseSchema,
} from '@nataskium/shared/schemas'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeFillBlanksRepository } from '../../src/features/fillBlanks'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll, nextTestJoinCode } from './testDatabase'

const SHARE_TOKEN_BYTES = 16
const FINISH_PER_MINUTE = 120
const SEGMENTS = ['Столица Франции — ', ', река — ', ', а язык — ', '.']
const BLANKS = ['Париж', 'Сена', 'французский']

let prisma: PrismaClient

async function seedFillBlanks(
  options: {
    deletedAt?: Date | null
    showAnswers?: boolean
    gradingScale?: string | null
    segments?: string[]
    blanks?: string[]
  } = {},
) {
  const teacher = await createTeacher(prisma)
  return prisma.quiz.create({
    data: {
      teacherId: teacher.id,
      type: 'fillblanks',
      title: 'Франция',
      shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'),
      joinCode: nextTestJoinCode(),
      showAnswers: options.showAnswers ?? false,
      gradingScale: options.gradingScale === undefined ? 'five' : options.gradingScale,
      timerMode: 'limit',
      timeLimitSeconds: 600,
      introTheme: 'nataskium-day',
      questions: { segments: options.segments ?? SEGMENTS, blanks: options.blanks ?? BLANKS },
      deletedAt: options.deletedAt ?? null,
    },
  })
}

async function request(method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { origin: TEST_WEB_ORIGIN }
  if (body !== undefined) headers['content-type'] = 'application/json'
  const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }
  return createTestApp({ prisma }).request(path, init, fromIp())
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

describe('GET /api/play/:token — заполнение пропусков', () => {
  it('type fillblanks: сегменты по порядку, слова — мультимножество, version — подпись, а не updatedAt', async () => {
    const row = await seedFillBlanks()

    const response = await request('GET', `/api/play/${row.shareToken}`)

    expect(response.status).toBe(200)
    const body = playFillBlanksResponseSchema.parse(await response.json())
    const stored = await makeFillBlanksRepository(prisma).findOwned(row.id, row.teacherId)
    expect(body).toMatchObject({
      type: 'fillblanks',
      title: 'Франция',
      showAnswers: false,
      timer: { mode: 'limit', seconds: 600 },
      introTheme: 'nataskium-day',
      version: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      segments: SEGMENTS,
    })
    expect(stored).not.toBeNull()
    expect(body.version).not.toBe(stored?.updatedAt.toISOString())
    const repeated = playFillBlanksResponseSchema.parse(await (await request('GET', `/api/play/${row.shareToken}`)).json())
    expect(repeated.version).toBe(body.version)
    expect([...body.words].sort()).toEqual([...BLANKS].sort())
  })

  it('no-leak: в теле нет blanks, id, токена, шкалы и данных автора', async () => {
    const row = await seedFillBlanks()

    const text = await (await request('GET', `/api/play/${row.shareToken}`)).text()

    for (const leak of ['"blanks"', 'correct', 'gradingScale', row.id, row.teacherId, row.shareToken]) {
      expect(text).not.toContain(leak)
    }
    expect(Object.keys(JSON.parse(text)).sort()).toEqual([
      'introTheme',
      'segments',
      'showAnswers',
      'timer',
      'title',
      'type',
      'version',
      'words',
    ])
  })

  it('слова перемешиваются заново: за серию запросов встречаются разные порядки', async () => {
    const row = await seedFillBlanks({
      segments: ['a ', ' b ', ' c ', ' d ', ' e'],
      blanks: ['слово1', 'слово2', 'слово3', 'слово4'],
    })
    const orders = new Set<string>()
    for (let i = 0; i < 25; i++) {
      const parsed = playFillBlanksResponseSchema.parse(await (await request('GET', `/api/play/${row.shareToken}`)).json())
      orders.add(parsed.words.join('|'))
    }

    expect(orders.size).toBeGreaterThan(1)
  })

  it('удалённое задание — 404', async () => {
    const row = await seedFillBlanks({ deletedAt: new Date() })

    expect((await request('GET', `/api/play/${row.shareToken}`)).status).toBe(404)
  })

  it('токен викторины — по-прежнему type quiz', async () => {
    const teacher = await createTeacher(prisma)
    const quiz = await prisma.quiz.create({
      data: {
        teacherId: teacher.id,
        title: 'Столицы',
        shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'),
        joinCode: nextTestJoinCode(),
        questions: [{ text: 'Q', imageId: null, options: [{ text: 'a', isCorrect: true, imageId: null }, { text: 'b', isCorrect: false, imageId: null }] }],
      },
    })

    const body = playActivityResponseSchema.parse(await (await request('GET', `/api/play/${quiz.shareToken}`)).json())
    expect(body.type).toBe('quiz')
    expect(playQuizResponseSchema.safeParse(body).success).toBe(true)
  })
})

describe('POST /api/play/:token/fill-blanks/finish', () => {
  async function versionOf(shareToken: string): Promise<string> {
    return playFillBlanksResponseSchema.parse(await (await request('GET', `/api/play/${shareToken}`)).json()).version
  }

  function finish(shareToken: string, body: unknown) {
    return request('POST', `/api/play/${shareToken}/fill-blanks/finish`, body)
  }

  it('все верно — 100 % и оценка; review нет при showAnswers = false', async () => {
    const row = await seedFillBlanks()

    const response = await finish(row.shareToken, { version: await versionOf(row.shareToken), answers: BLANKS })

    expect(response.status).toBe(200)
    expect(playFillBlanksFinishResponseSchema.parse(await response.json())).toEqual({
      result: { percent: 100, grade: '5', correctCount: 3, partialCount: 0, totalCount: 3 },
    })
  })

  it('showAnswers = true: review = { blanks, results }', async () => {
    const row = await seedFillBlanks({ showAnswers: true })
    const answers = ['Сена', null, 'французский']

    const body = playFillBlanksFinishResponseSchema.parse(
      await (await finish(row.shareToken, { version: await versionOf(row.shareToken), answers })).json(),
    )

    expect(body.result).toEqual({ percent: 33, grade: '2', correctCount: 1, partialCount: 0, totalCount: 3 })
    expect(body.review).toEqual({ blanks: BLANKS, results: [false, false, true] })
  })

  it('null на всех позициях — 200 и 0 %', async () => {
    const row = await seedFillBlanks({ gradingScale: null })

    const response = await finish(row.shareToken, { version: await versionOf(row.shareToken), answers: [null, null, null] })

    expect(response.status).toBe(200)
    expect(playFillBlanksFinishResponseSchema.parse(await response.json()).result).toEqual({
      percent: 0,
      grade: null,
      correctCount: 0,
      partialCount: 0,
      totalCount: 3,
    })
  })

  it('правка названия версию не меняет, finish — 200; после правки ответа — 409 раньше проверки длины answers', async () => {
    const row = await seedFillBlanks()
    const version = await versionOf(row.shareToken)
    await prisma.quiz.update({ where: { id: row.id }, data: { title: 'Обновлено', updatedAt: new Date(Date.now() + 5000) } })
    expect(await versionOf(row.shareToken)).toBe(version)
    const finished = await finish(row.shareToken, { version, answers: BLANKS })
    expect(finished.status).toBe(200)
    expect(playFillBlanksFinishResponseSchema.parse(await finished.json()).result.percent).toBe(100)

    const questions = { segments: SEGMENTS, blanks: ['Париж', 'Луара', 'французский'] }
    await prisma.quiz.update({ where: { id: row.id }, data: { questions, updatedAt: new Date(Date.now() + 10_000) } })

    expect((await finish(row.shareToken, { version, answers: [null] })).status).toBe(409)
  })

  it('400: длина ±1, чужое слово, пробелы, регистр, дубль; введённое слово не утекает', async () => {
    const row = await seedFillBlanks()
    const version = await versionOf(row.shareToken)

    for (const answers of [
      BLANKS.slice(0, 2),
      [...BLANKS, null],
      ['Париж', 'Сена', 'секретное'],
      ['Париж', 'Сена', '   '],
      ['Париж', 'Сена', ' французский '],
      ['Париж', 'Сена', 'Французский'],
      ['Париж', 'Париж', 'Сена'],
    ]) {
      const response = await finish(row.shareToken, { version, answers })
      expect(response.status, JSON.stringify(answers)).toBe(400)
      expect(await response.text()).not.toContain('секретное')
    }
  })

  it.each([
    ['ten', '8'],
    ['five', '4'],
    ['letter', 'C'],
    [null, null],
  ])('3 из 4 верно (75 %): шкала %s → оценка %s', async (gradingScale, grade) => {
    const blanks = ['А', 'Б', 'В', 'Г']
    const row = await seedFillBlanks({ segments: ['1 ', ' 2 ', ' 3 ', ' 4 ', ' 5'], blanks, gradingScale })

    const body = playFillBlanksFinishResponseSchema.parse(
      await (await finish(row.shareToken, { version: await versionOf(row.shareToken), answers: ['А', 'Б', 'В', null] })).json(),
    )

    expect(body.result).toEqual({ percent: 75, grade, correctCount: 3, partialCount: 0, totalCount: 4 })
  })

  it('удалённое или удалённый аккаунт (GDPR) — 404', async () => {
    const row = await seedFillBlanks()
    const version = await versionOf(row.shareToken)
    await prisma.teacher.delete({ where: { id: row.teacherId } })

    expect((await finish(row.shareToken, { version, answers: BLANKS })).status).toBe(404)
  })

  it('не сохраняет попытку в БД (в БД нет изменений при прохождении игры)', async () => {
    const row = await seedFillBlanks()
    const before = await prisma.quiz.findUniqueOrThrow({ where: { id: row.id } })

    const response = await finish(row.shareToken, { version: await versionOf(row.shareToken), answers: BLANKS })
    expect(response.status).toBe(200)
    expect(playFillBlanksFinishResponseSchema.parse(await response.json()).result.percent).toBe(100)

    const after = await prisma.quiz.findUniqueOrThrow({ where: { id: row.id } })
    expect(after).toEqual(before)
  })

  it('121-й запрос finish с одного IP — 429; бюджет общий для всех типов', async () => {
    const app = createTestApp({ prisma })
    const row = await seedFillBlanks()
    const ip = '10.0.0.43'
    const send = (path: string, body: unknown) => {
      const headers: Record<string, string> = { origin: TEST_WEB_ORIGIN, 'content-type': 'application/json' }
      return app.request(path, { method: 'POST', headers, body: JSON.stringify(body) }, fromIp(ip))
    }
    const version = await versionOf(row.shareToken)
    for (let i = 0; i < FINISH_PER_MINUTE; i += 1) {
      const unknownPath = `/api/play/${randomBytes(SHARE_TOKEN_BYTES).toString('base64url')}/finish`
      expect((await send(unknownPath, { version: 'v1', answers: [[0]] })).status).toBe(404)
    }

    expect((await send(`/api/play/${row.shareToken}/fill-blanks/finish`, { version, answers: BLANKS })).status).toBe(429)
  })
})
