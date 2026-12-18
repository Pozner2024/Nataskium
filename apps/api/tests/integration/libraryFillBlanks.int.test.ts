import { randomBytes } from 'node:crypto'
import {
  MAX_ACTIVITIES_PER_TEACHER,
  fillBlanksResponseSchema,
  libraryListResponseSchema,
  libraryTakeResponseSchema,
  playActivityResponseSchema,
  playFillBlanksFinishResponseSchema,
} from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll, nextTestJoinCode } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const SHARE_TOKEN_BYTES = 16
const CONTENT = {
  segments: ['Столица Франции — ', ', а река — ', '.'],
  blanks: ['Париж', 'Сена'],
}

let prisma: PrismaClient

async function seedFillBlanks(
  teacherId: string,
  overrides: { title?: string; isPublic?: boolean; moderationHiddenAt?: Date; deletedAt?: Date } = {},
) {
  return prisma.quiz.create({
    data: {
      teacherId,
      type: 'fillblanks',
      title: overrides.title ?? 'Франция',
      shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'),
      joinCode: nextTestJoinCode(),
      showAnswers: true,
      gradingScale: 'five',
      timerMode: 'stopwatch',
      questions: CONTENT,
      ...overrides,
    },
  })
}

async function seedQuizzes(teacherId: string, count: number) {
  await prisma.quiz.createMany({
    data: Array.from({ length: count }, () => ({
      teacherId,
      title: 'Викторина',
      shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'),
      joinCode: nextTestJoinCode(),
      questions: [{ text: 'Q', imageId: null, options: [{ text: 'a', isCorrect: true, imageId: null }, { text: 'b', isCorrect: false, imageId: null }] }],
    })),
  })
}

async function request(method: string, path: string, options: { teacherId?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = { origin: TEST_WEB_ORIGIN }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.teacherId !== undefined) headers.authorization = `Bearer ${await tokens.signAccessToken(options.teacherId)}`
  return createTestApp({ prisma }).request(
    path,
    { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) },
    fromIp(),
  )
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

describe('библиотека: заполнение пропусков', () => {
  it('список содержит type, questionCount и thumbnail без blanks, работает фильтр ?type=fillblanks и поиск ?q=', async () => {
    const author = await createTeacher(prisma)
    await seedFillBlanks(author.id, { title: 'Города Франции' })

    const text = await (await request('GET', '/api/library?type=fillblanks&q=%D0%A4%D1%80%D0%B0%D0%BD%D1%86')).text()
    expect(text).not.toContain('Париж')
    expect(text).not.toContain('Сена')

    const { quizzes } = libraryListResponseSchema.parse(JSON.parse(text))
    expect(quizzes).toMatchObject([
      {
        type: 'fillblanks',
        title: 'Города Франции',
        questionCount: CONTENT.blanks.length,
        thumbnail: {
          type: 'fillblanks',
          segments: CONTENT.segments,
          blankCount: CONTENT.blanks.length,
        },
      },
    ])
  })

  it('игра из библиотеки и завершение: без ответов в GET, с оценкой в finish', async () => {
    const author = await createTeacher(prisma)
    const row = await seedFillBlanks(author.id)

    const text = await (await request('GET', `/api/library/play/${row.publicNumber}`)).text()
    const activity = playActivityResponseSchema.parse(JSON.parse(text))
    if (activity.type !== 'fillblanks') throw new Error('expected fillblanks')
    expect(activity.segments).toEqual(CONTENT.segments)
    expect([...activity.words].sort()).toEqual([...CONTENT.blanks].sort())
    for (const leak of ['"blanks"', 'shareToken', row.id, row.shareToken, author.id]) expect(text).not.toContain(leak)

    const finishRes = await request('POST', `/api/library/play/${row.publicNumber}/fill-blanks/finish`, {
      body: { version: activity.version, answers: CONTENT.blanks },
    })
    expect(finishRes.status).toBe(200)
    expect(playFillBlanksFinishResponseSchema.parse(await finishRes.json())).toEqual({
      result: { percent: 100, grade: '5', correctCount: 2, partialCount: 0, totalCount: 2 },
      review: { blanks: CONTENT.blanks, results: [true, true] },
    })
  })

  it('«Взять себе»: копия учителя непубличная, с теми же сегментами и словами, в библиотеке не появляется', async () => {
    const author = await createTeacher(prisma)
    const taker = await createTeacher(prisma)
    const source = await seedFillBlanks(author.id)

    const response = await request('POST', `/api/library/${source.publicNumber}/take`, { teacherId: taker.id })

    expect(response.status).toBe(201)
    const { quizId, type } = libraryTakeResponseSchema.parse(await response.json())
    expect(type).toBe('fillblanks')
    const copy = await prisma.quiz.findUniqueOrThrow({ where: { id: quizId } })
    expect(copy).toMatchObject({
      teacherId: taker.id,
      type: 'fillblanks',
      isPublic: false,
      timerMode: 'stopwatch',
      gradingScale: 'five',
      questions: CONTENT,
    })
    expect(copy.shareToken).not.toBe(source.shareToken)

    const got = fillBlanksResponseSchema.parse(await (await request('GET', `/api/fill-blanks/${quizId}`, { teacherId: taker.id })).json())
    expect(got.segments).toEqual(CONTENT.segments)
    expect(got.blanks).toEqual(CONTENT.blanks)

    const { quizzes } = libraryListResponseSchema.parse(await (await request('GET', '/api/library')).json())
    expect(quizzes.map((quiz) => quiz.number)).toEqual([source.publicNumber])
  })

  it(`«Взять себе»: лимит ${MAX_ACTIVITIES_PER_TEACHER} общий — при полном лимите 409, копия не создана`, async () => {
    const author = await createTeacher(prisma)
    const taker = await createTeacher(prisma)
    const source = await seedFillBlanks(author.id)
    await seedQuizzes(taker.id, MAX_ACTIVITIES_PER_TEACHER)

    expect((await request('POST', `/api/library/${source.publicNumber}/take`, { teacherId: taker.id })).status).toBe(409)
    expect(await prisma.quiz.count({ where: { teacherId: taker.id, type: 'fillblanks' } })).toBe(0)
  })

  it('непубличное, скрытое модерацией и удалённое — игра и «Взять себе» 404, в списке не видно', async () => {
    const author = await createTeacher(prisma)
    const taker = await createTeacher(prisma)
    const rows = [
      await seedFillBlanks(author.id, { isPublic: false }),
      await seedFillBlanks(author.id, { moderationHiddenAt: new Date() }),
      await seedFillBlanks(author.id, { deletedAt: new Date() }),
    ]

    for (const row of rows) {
      expect((await request('GET', `/api/library/play/${row.publicNumber}`)).status).toBe(404)
      expect((await request('POST', `/api/library/${row.publicNumber}/take`, { teacherId: taker.id })).status).toBe(404)
    }
    expect(await prisma.quiz.count({ where: { teacherId: taker.id } })).toBe(0)
    const { quizzes } = libraryListResponseSchema.parse(await (await request('GET', '/api/library')).json())
    expect(quizzes).toEqual([])
  })
})
