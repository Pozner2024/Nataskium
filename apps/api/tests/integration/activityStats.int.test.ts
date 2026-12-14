import {
  activityStatsResponseSchema,
  playQuizResponseSchema,
  quizResponseSchema,
  type QuizInput,
} from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, createTestApp, fromIp } from '../fakes/testApp'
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
  }

  it('накапливает счётчики по /api/play, игнорирует /api/library/play, сохраняет при переименовании и сбрасывает при правке вариантов', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const quiz = await createQuiz(app, owner.id)

    const ownerAuth = await authHeader(owner.id)
    const otherAuth = await authHeader(other.id)

    // 1. Новое задание — 0 прохождений
    const emptyRes = await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })
    expect(emptyRes.status).toBe(200)
    const emptyStats = activityStatsResponseSchema.parse(await emptyRes.json())
    expect(emptyStats.completions).toBe(0)
    expect(emptyStats.averagePercent).toBeNull()
    expect(emptyStats.items).toHaveLength(2)

    // 2. Два прохождения по личной ссылке учителя: 100% ([1],[1]) и 50% ([0],[1])
    await playAndFinish(app, `/api/play/${quiz.shareToken}`, [[1], [1]])
    await playAndFinish(app, `/api/play/${quiz.shareToken}`, [[0], [1]])

    // 3. Публикуем задание в библиотеке и проходим через /api/library/play/:number — статистика не меняется
    await prisma.quiz.update({ where: { id: quiz.id }, data: { isPublic: true, publicNumber: 77 } })
    await playAndFinish(app, '/api/library/play/77', [[0], [0]])

    const filledRes = await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })
    expect(filledRes.status).toBe(200)
    const filled = activityStatsResponseSchema.parse(await filledRes.json())
    expect(filled.completions).toBe(2)
    expect(filled.averagePercent).toBe(75)
    expect(filled.items).toEqual([
      { index: 0, label: 'Столица Франции?', sublabel: null, attempts: 2, correct: 1, wrong: 1, errorRate: 50 },
      { index: 1, label: '2 + 2 = ?', sublabel: null, attempts: 2, correct: 2, wrong: 0, errorRate: 0 },
    ])

    // 4. Чужой учитель получает 404 на чтение и сброс
    const foreignGet = await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: otherAuth })
    const foreignDel = await app.request(`/api/quizzes/${quiz.id}/stats`, {
      method: 'DELETE',
      headers: otherAuth,
    })
    expect(foreignGet.status).toBe(404)
    expect(foreignDel.status).toBe(404)

    // 5. Переименование задания не сбрасывает статистику
    const renameRes = await app.request(`/api/quizzes/${quiz.id}`, {
      method: 'PATCH',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...QUIZ_INPUT, title: 'Новое название' }),
    })
    expect(renameRes.status).toBe(200)
    const afterRename = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    expect(afterRename.title).toBe('Новое название')
    expect(afterRename.completions).toBe(2)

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
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...QUIZ_INPUT, questions: editedQuestions }),
    })
    expect(editRes.status).toBe(200)
    const afterEdit = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    expect(afterEdit.completions).toBe(0)
    expect(afterEdit.averagePercent).toBeNull()

    // 7. Новое прохождение после правки заменяет старую строку quiz_stats (а не прибавляется к ней)
    await playAndFinish(app, `/api/play/${quiz.shareToken}`, [[1], [0]])
    const fresh = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    expect(fresh.completions).toBe(1)
    expect(fresh.averagePercent).toBe(50)

    // 8. Ручной сброс статистики (DELETE /:id/stats)
    const resetRes = await app.request(`/api/quizzes/${quiz.id}/stats`, {
      method: 'DELETE',
      headers: ownerAuth,
    })
    expect(resetRes.status).toBe(204)
    const afterReset = activityStatsResponseSchema.parse(
      await (await app.request(`/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })).json(),
    )
    expect(afterReset.completions).toBe(0)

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
