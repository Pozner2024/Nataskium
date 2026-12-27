import {
  activityStatsResponseSchema,
  playFinishResponseSchema,
  playQuizResponseSchema,
  quizResponseSchema,
  type QuizInput,
} from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import { computeStatsContentHash } from '../../src/features/stats'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })

const QUIZ_INPUT: QuizInput = {
  title: 'Неправильные глаголы',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  questions: [
    {
      text: 'Столица Франции?',
      imageId: null,
      options: [
        { text: 'Рим', isCorrect: false, imageId: null },
        { text: 'Париж', isCorrect: true, imageId: null },
      ],
    },
    {
      text: '2 + 2 = ?',
      imageId: null,
      options: [
        { text: '3', isCorrect: false, imageId: null },
        { text: '4', isCorrect: true, imageId: null },
      ],
    },
  ],
}

describe('Интеграция: анонимная статистика по вопросам (ADR-0022)', () => {
  let prisma: PrismaClient

  beforeAll(async () => {
    prisma = await createTestPrisma()
  })

  beforeEach(async () => {
    await truncateAll(prisma)
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function authHeader(teacherId: string) {
    return { Authorization: `Bearer ${await tokens.signAccessToken(teacherId)}` }
  }

  it.each(['/api/quizzes', '/api/quizzes/trash', '/api/folders'])('%s: список учителя не остаётся в кешах', async (path) => {
    const teacher = await createTeacher(prisma)
    const response = await createTestApp({ prisma }).request(path, { headers: await authHeader(teacher.id) }, fromIp())
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })

  async function createQuiz(app: ReturnType<typeof createTestApp>, teacherId: string) {
    const res = await app.request(
      '/api/quizzes',
      {
        method: 'POST',
        headers: { ...(await authHeader(teacherId)), 'Content-Type': 'application/json' },
        body: JSON.stringify(QUIZ_INPUT),
      },
      fromIp(),
    )
    expect(res.status).toBe(201)
    return quizResponseSchema.parse(await res.json()).quiz
  }

  async function playAndFinish(
    app: ReturnType<typeof createTestApp>,
    pathPrefix: string,
    answers: number[][],
  ) {
    const getRes = await app.request(pathPrefix, { method: 'GET' }, fromIp())
    expect(getRes.status).toBe(200)
    const { quiz } = playQuizResponseSchema.parse(await getRes.json())
    const finishRes = await app.request(
      `${pathPrefix}/finish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: quiz.version, answers }),
      },
      fromIp(),
    )
    expect(finishRes.status).toBe(200)
    return playFinishResponseSchema.parse(await finishRes.json()).result
  }

  it('не включает историческую выборку в первую группу новых прохождений', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const quiz = await createQuiz(app, owner.id)
    const activity = await prisma.quiz.findUniqueOrThrow({ where: { id: quiz.id }, select: { questions: true } })
    const historicalCount = 3

    // Состояние после миграции: три старых результата сохранены, но не опубликованы.
    await prisma.quizStats.create({
      data: {
        quizId: quiz.id, contentHash: computeStatsContentHash('quiz', activity.questions),
        completions: historicalCount, percentSum: 300n, baselineCompletions: historicalCount, baselinePercentSum: 300n,
        items: { create: [0, 1].map((itemIndex) => ({
          itemIndex, attempts: historicalCount, correct: historicalCount,
          baselineAttempts: historicalCount, baselineCorrect: historicalCount,
        })) },
      },
    })
    const headers = await authHeader(owner.id)
    const readStats = async () => activityStatsResponseSchema.parse(await (await app.request(
      `/api/quizzes/${quiz.id}/stats`, { headers },
    )).json())
    const empty = await readStats()
    expect(empty).toMatchObject({ completions: 0, averagePercent: null, items: [] })

    for (let i = 0; i < 4; i++) {
      await playAndFinish(app, `/api/play/${quiz.shareToken}`, [[0], [0]])
      expect(await readStats()).toEqual(empty)
    }
    await playAndFinish(app, `/api/play/${quiz.shareToken}`, [[1], [0]])
    const report = await readStats()
    expect(report).toMatchObject({
      completions: 5, averagePercent: 10,
      items: [{ attempts: 5, correct: 1 }, { attempts: 5, correct: 0 }],
    })
    expect(await prisma.quizStats.findUnique({ where: { quizId: quiz.id } })).toMatchObject({
      completions: 8, percentSum: 350n,
      baselineCompletions: 3, baselinePercentSum: 300n, publishedCompletions: 5, publishedPercentSum: 50n,
    })
  })

  it('накапливает счётчики по /api/play, игнорирует /api/library/play, сохраняет при переименовании и сбрасывает при правке вариантов', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const quiz = await createQuiz(app, owner.id)

    const ownerAuth = await authHeader(owner.id)
    const otherAuth = await authHeader(other.id)

    const playPath = `/api/play/${quiz.shareToken}`
    const statsPath = `/api/quizzes/${quiz.id}/stats`
    async function readStats() {
      const response = await app.request(statsPath, { headers: ownerAuth })
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('private, no-store')
      return activityStatsResponseSchema.parse(await response.json())
    }

    const unpublished = await readStats()
    expect(unpublished).toEqual({
      activityId: quiz.id, type: 'quiz', title: quiz.title, supported: true,
      completions: 0, averagePercent: null, items: [],
    })

    const attempts = [
      { answers: [[1], [1]], percent: 100 },
      { answers: [[0], [1]], percent: 50 },
      { answers: [[0], [0]], percent: 0 },
      { answers: [[1], [0]], percent: 50 },
    ]
    for (const { answers, percent } of attempts) {
      expect((await playAndFinish(app, playPath, answers)).percent).toBe(percent)
      expect(await readStats()).toEqual(unpublished)
    }
    await prisma.quiz.update({ where: { id: quiz.id }, data: { isPublic: true, publicNumber: 77 } })
    expect((await playAndFinish(app, '/api/library/play/77', [[0], [0]])).percent).toBe(0)
    expect(await readStats()).toEqual(unpublished)
    expect(await prisma.quizStats.findUnique({ where: { quizId: quiz.id }, select: { completions: true } }))
      .toEqual({ completions: 4 })

    expect((await playAndFinish(app, playPath, [[1], [1]])).percent).toBe(100)
    const checkpoint = await readStats()
    expect(checkpoint).toMatchObject({ completions: 5, averagePercent: 60 })
    expect(checkpoint.items).toEqual([
      { index: 0, label: 'Столица Франции?', sublabel: null, attempts: 5, correct: 3, wrong: 2, errorRate: 40 },
      { index: 1, label: '2 + 2 = ?', sublabel: null, attempts: 5, correct: 3, wrong: 2, errorRate: 40 },
    ])

    for (const answers of [[[0], [0]], [[0], [0]], [[0], [0]], [[1], [0]]]) {
      await playAndFinish(app, playPath, answers)
      expect(await readStats()).toEqual(checkpoint)
    }
    await playAndFinish(app, playPath, [[0], [0]])
    const filled = await readStats()
    expect(filled).toMatchObject({ completions: 10, averagePercent: 35 })
    expect(filled.items).toEqual([
      { index: 0, label: 'Столица Франции?', sublabel: null, attempts: 10, correct: 4, wrong: 6, errorRate: 60 },
      { index: 1, label: '2 + 2 = ?', sublabel: null, attempts: 10, correct: 3, wrong: 7, errorRate: 70 },
    ])
    await playAndFinish(app, playPath, [[1], [1]])
    expect(await readStats()).toEqual(filled)

    // 4. Чужой учитель получает 404 на чтение и сброс
    const foreignGet = await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: otherAuth })
    const foreignDel = await app.request(`/api/quizzes/${quiz.id}/stats`, {
      method: 'DELETE',
      headers: otherAuth,
    })
    expect(foreignGet.status).toBe(404)
    expect(foreignDel.status).toBe(404)

    // 5. Переименование задания не сбрасывает статистику
    const loaded = await app.request(`/api/quizzes/${quiz.id}`, { headers: ownerAuth })
    const renameRes = await app.request(`/api/quizzes/${quiz.id}`, {
      method: 'PATCH',
      headers: { ...ownerAuth, 'Content-Type': 'application/json', 'If-Match': activityEtag(loaded) },
      body: JSON.stringify({ ...QUIZ_INPUT, title: 'Новое название' }),
    })
    expect(renameRes.status).toBe(200)
    const afterRename = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    expect(afterRename).toEqual({ ...filled, title: 'Новое название' })

    // 6. Правка текста варианта ответа меняет content_hash — статистика автоматически сбрасывается
    const editedQuestions = [
      {
        ...QUIZ_INPUT.questions[0]!,
        options: [
          { text: 'Марсель', isCorrect: false, imageId: null },
          { text: 'Париж', isCorrect: true, imageId: null },
        ],
      },
      QUIZ_INPUT.questions[1]!,
    ]
    const editRes = await app.request(`/api/quizzes/${quiz.id}`, {
      method: 'PATCH',
      headers: { ...ownerAuth, 'Content-Type': 'application/json', 'If-Match': activityEtag(renameRes) },
      body: JSON.stringify({ ...QUIZ_INPUT, title: 'Новое название', questions: editedQuestions }),
    })
    expect(editRes.status).toBe(200)
    const afterEdit = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    const editedUnpublished = { ...unpublished, title: 'Новое название' }
    expect(afterEdit).toEqual(editedUnpublished)
    expect(await prisma.quizStats.count({ where: { quizId: quiz.id } })).toBe(0)
    expect(await prisma.quizItemStat.count({ where: { quizId: quiz.id } })).toBe(0)

    // После правки четыре новых результата по-прежнему скрыты; одновременные записи не теряют попытки.
    await Promise.all(Array.from({ length: 4 }, () => playAndFinish(app, playPath, [[1], [0]])))
    expect(await readStats()).toEqual(editedUnpublished)
    await playAndFinish(app, playPath, [[1], [0]])
    expect(await readStats()).toMatchObject({ completions: 5, averagePercent: 50 })
    await playAndFinish(app, playPath, [[1], [1]])

    // 8. Ручной сброс статистики (DELETE /:id/stats)
    const resetRes = await app.request(`/api/quizzes/${quiz.id}/stats`, {
      method: 'DELETE',
      headers: ownerAuth,
    })
    expect(resetRes.status).toBe(204)
    const afterReset = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    expect(afterReset).toEqual(editedUnpublished)
    expect(await prisma.quizStats.count({ where: { quizId: quiz.id } })).toBe(0)
    expect(await prisma.quizItemStat.count({ where: { quizId: quiz.id } })).toBe(0)

    // 9. Каскадное удаление при физическом удалении задания (и 404 при удалении в корзину)
    await playAndFinish(app, `/api/play/${quiz.shareToken}`, [[1], [1]])
    expect(await prisma.quizStats.count({ where: { quizId: quiz.id } })).toBe(1)
    expect(await prisma.quizItemStat.count({ where: { quizId: quiz.id } })).toBe(2)

    const softDel = await app.request(`/api/quizzes/${quiz.id}`, { method: 'DELETE', headers: ownerAuth })
    expect(softDel.status).toBe(204)
    const trashedStats = await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })
    expect(trashedStats.status).toBe(404)

    const permDel = await app.request(`/api/quizzes/${quiz.id}/permanent`, {
      method: 'DELETE',
      headers: ownerAuth,
    })
    expect(permDel.status).toBe(204)
    expect(await prisma.quizStats.count({ where: { quizId: quiz.id } })).toBe(0)
    expect(await prisma.quizItemStat.count({ where: { quizId: quiz.id } })).toBe(0)
  })
})
