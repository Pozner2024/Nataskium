import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AI_LIMITS } from '../../src/features/ai'
import { ASSISTANT_LIMITS } from '../../src/features/assistant'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import type { AiProvider } from '../../src/shared/application/aiProvider'
import { ExternalServiceError } from '../../src/shared/errors'
import { makeAiBudget } from '../../src/shared/infrastructure'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher, days, fromNow } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const GENERATE = '/api/ai/generate'
const ASK = '/api/assistant/ask'
const QUIZ_INPUT = { kind: 'quiz', prompt: 'Сложение', ageRange: '9-11', count: 2, language: 'ru' }
const ASK_INPUT = { question: 'Как создать задание?', context: 'editor', locale: 'ru' }
const QUIZ_OUTPUT = JSON.stringify({
  title: 'Сложение',
  questions: [
    { text: '1 + 1 = ?', options: [{ text: '2', isCorrect: true }, { text: '3', isCorrect: false }] },
    { text: '2 + 2 = ?', options: [{ text: '4', isCorrect: true }, { text: '5', isCorrect: false }] },
  ],
})
type TestApp = ReturnType<typeof createTestApp>

async function post(app: TestApp, path: typeof GENERATE | typeof ASK, teacherId?: string, signal?: AbortSignal) {
  const headers = new Headers({ origin: TEST_WEB_ORIGIN, 'content-type': 'application/json' })
  if (teacherId) headers.set('authorization', 'Bearer ' + await tokens.signAccessToken(teacherId))
  return app.request(path, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify(path === GENERATE ? QUIZ_INPUT : ASK_INPUT),
  }, fromIp())
}

describe('Суточные лимиты ИИ в PostgreSQL', () => {
  let prisma: PrismaClient

  beforeAll(async () => { prisma = await createTestPrisma() })
  beforeEach(async () => { await truncateAll(prisma) })
  afterAll(async () => { await prisma.$disconnect() })

  async function used(key: string) {
    return (await prisma.aiBudget.findUnique({ where: { key } }))?.used ?? 0
  }

  it('после пересоздания приложения и клиента не теряет лимит учителя и откатывает общий счётчик при 429', async () => {
    const { id } = await createTeacher(prisma)
    const key = 'generation/' + id
    const complete = vi.fn<AiProvider['complete']>().mockResolvedValue(QUIZ_OUTPUT)
    await prisma.aiBudget.create({
      data: { key, teacherId: id, used: AI_LIMITS.perTeacherDay.max - 1, expiresAt: fromNow(days(1)) },
    })
    const app = createTestApp({ prisma, aiProvider: { complete } })
    expect((await post(app, GENERATE, id)).status).toBe(200)
    await prisma.$disconnect()
    prisma = await createTestPrisma()
    const restarted = createTestApp({ prisma, aiProvider: { complete } })
    const denied = await post(restarted, GENERATE, id)
    expect(denied.status).toBe(429)
    expect(Number(denied.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(await used('generation')).toBe(1)
    expect(await used(key)).toBe(AI_LIMITS.perTeacherDay.max)
    expect(complete).toHaveBeenCalledTimes(1)
    const other = await createTeacher(prisma)
    expect((await post(restarted, GENERATE, other.id)).status).toBe(200)
    expect((await post(restarted, ASK, id)).status).toBe(200)
    expect(await used('assistant/' + id)).toBe(1)
  })

  it('две реплики делят последний глобальный запрос; у отклонённого учителя нет списания', async () => {
    const first = await createTeacher(prisma)
    const second = await createTeacher(prisma)
    const complete = vi.fn<AiProvider['complete']>().mockResolvedValue(QUIZ_OUTPUT)
    await prisma.aiBudget.create({
      data: { key: 'generation', used: AI_LIMITS.globalDay.max - 1, expiresAt: fromNow(days(1)) },
    })
    const otherClient = await createTestPrisma()
    try {
      const responses = await Promise.all([
        post(createTestApp({ prisma, aiProvider: { complete } }), GENERATE, first.id),
        post(createTestApp({ prisma: otherClient, aiProvider: { complete } }), GENERATE, second.id),
      ])
      expect(responses.map((response) => response.status).sort()).toEqual([200, 429])
      expect(complete).toHaveBeenCalledTimes(1)
      expect(await used('generation')).toBe(AI_LIMITS.globalDay.max)
      expect(await used('generation/' + first.id) + await used('generation/' + second.id)).toBe(1)
    } finally {
      await otherClient.$disconnect()
    }
  })

  it('возвращает обе квоты при 503 у генератора и гостевого помощника, но считает успешную попытку', async () => {
    const { id } = await createTeacher(prisma)
    const complete = vi.fn<AiProvider['complete']>()
      .mockRejectedValueOnce(new ExternalServiceError('ai-provider', 503))
      .mockRejectedValueOnce(new ExternalServiceError('ai-provider', 503))
      .mockResolvedValueOnce(QUIZ_OUTPUT)
      .mockResolvedValueOnce('Откройте редактор.')
    const app = createTestApp({ prisma, aiProvider: { complete } })
    expect((await post(app, GENERATE, id)).status).toBe(503)
    expect((await post(app, ASK)).status).toBe(503)
    const keys = ['generation', 'generation/' + id, 'assistant', 'assistant/guest']
    expect(await Promise.all(keys.map(used))).toEqual([0, 0, 0, 0])
    expect((await post(app, GENERATE, id)).status).toBe(200)
    expect((await post(app, ASK)).status).toBe(200)
    expect(await Promise.all(keys.map(used))).toEqual([1, 1, 1, 1])
  })

  it('при отмене во время резервирования возвращает квоту до обращения к провайдеру', async () => {
    const { id } = await createTeacher(prisma)
    const controller = new AbortController()
    const complete = vi.fn<AiProvider['complete']>().mockResolvedValue(QUIZ_OUTPUT)
    const reserve = makeAiBudget(prisma, 'generation', AI_LIMITS)
    const app = createTestApp({
      prisma,
      aiProvider: { complete },
      aiBudgets: {
        generation: async (teacherId) => {
          const refund = await reserve(teacherId)
          controller.abort()
          return refund
        },
        assistant: makeAiBudget(prisma, 'assistant', ASSISTANT_LIMITS),
      },
    })
    expect((await post(app, GENERATE, id, controller.signal)).status).toBe(408)
    expect(complete).not.toHaveBeenCalled()
    expect(await used('generation')).toBe(0)
    expect(await used('generation/' + id)).toBe(0)
  })

  it('если возврат в БД не удался, сохраняет 503, освобождает часовой лимит гостя и не повторяет возврат', async () => {
    const complete = vi.fn<AiProvider['complete']>()
      .mockRejectedValueOnce(new ExternalServiceError('ai-provider', 503))
      .mockResolvedValue('Готово')
    const reserve = makeAiBudget(prisma, 'assistant', ASSISTANT_LIMITS)
    const failedRefund = vi.fn(async () => { throw new Error('Тестовый сбой возврата') })
    const app = createTestApp({
      prisma,
      aiProvider: { complete },
      aiBudgets: {
        generation: makeAiBudget(prisma, 'generation', AI_LIMITS),
        assistant: async (teacherId) => {
          await reserve(teacherId)
          return failedRefund
        },
      },
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      expect((await post(app, ASK)).status).toBe(503)
      expect(failedRefund).toHaveBeenCalledTimes(1)
      expect(log).toHaveBeenCalledWith('AiBudgetRefundFailed')
      expect(JSON.stringify(log.mock.calls)).not.toContain('Тестовый сбой возврата')
      for (let i = 0; i < ASSISTANT_LIMITS.perGuestHour.max; i++) {
        expect((await post(app, ASK)).status).toBe(200)
      }
      expect((await post(app, ASK)).status).toBe(429)
    } finally {
      log.mockRestore()
    }
  })

  it('ошибка 502 после двух ответов провайдера расходует ровно одну квоту', async () => {
    const { id } = await createTeacher(prisma)
    const complete = vi.fn<AiProvider['complete']>().mockResolvedValue('invalid')
    const app = createTestApp({ prisma, aiProvider: { complete } })
    expect((await post(app, GENERATE, id)).status).toBe(502)
    expect(complete).toHaveBeenCalledTimes(2)
    expect(await used('generation')).toBe(1)
    expect(await used('generation/' + id)).toBe(1)
  })

  it('исчерпание гостевой квоты не списывает общую и не мешает учителю', async () => {
    const { id } = await createTeacher(prisma)
    const app = createTestApp({ prisma, aiProvider: { complete: async () => 'Ответ' } })
    await prisma.aiBudget.create({
      data: { key: 'assistant/guest', used: ASSISTANT_LIMITS.guestGlobalDay.max, expiresAt: fromNow(days(1)) },
    })
    expect((await post(app, ASK)).status).toBe(429)
    expect(await used('assistant')).toBe(0)
    expect((await post(app, ASK, id)).status).toBe(200)
    expect(await used('assistant')).toBe(1)
    expect(await used('assistant/' + id)).toBe(1)
  })

  it('не списывает чужую квоту при повторном возврате и не затрагивает новое окно', async () => {
    const { id } = await createTeacher(prisma)
    const reserve = makeAiBudget(prisma, 'generation', AI_LIMITS)
    const refund = await reserve(id)
    const lateRefund = await reserve(id)
    await Promise.all([refund(), refund()])
    expect(await used('generation')).toBe(1)
    expect(await used('generation/' + id)).toBe(1)
    await prisma.aiBudget.updateMany({ data: { expiresAt: new Date(0) } })
    await reserve(id)
    await lateRefund()
    expect(await used('generation')).toBe(1)
    expect(await used('generation/' + id)).toBe(1)
  })

  it('при удалении учителя убирает его счётчик, но сохраняет общий; старый токен получает 401', async () => {
    const { id } = await createTeacher(prisma)
    const complete = vi.fn<AiProvider['complete']>().mockResolvedValue(QUIZ_OUTPUT)
    const app = createTestApp({ prisma, aiProvider: { complete } })
    expect((await post(app, GENERATE, id)).status).toBe(200)
    await prisma.teacher.delete({ where: { id } })
    expect(await prisma.aiBudget.count({ where: { teacherId: id } })).toBe(0)
    expect((await post(app, GENERATE, id)).status).toBe(401)
    expect(await used('generation')).toBe(1)
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it.each([
    { path: GENERATE, limits: AI_LIMITS, feature: 'generation' },
    { path: ASK, limits: ASSISTANT_LIMITS, feature: 'assistant' },
  ] as const)('после смены суток в БД старое окно процесса не ограничивает $feature', async ({ path, limits, feature }) => {
    const { id } = await createTeacher(prisma)
    const app = createTestApp({ prisma, aiProvider: { complete: async () => QUIZ_OUTPUT } })
    expect((await post(app, path, id)).status).toBe(200)
    await prisma.aiBudget.updateMany({ data: { expiresAt: new Date(0) } })
    // После перезапуска локальное окно начинается позже окна БД. Минутные лимиты оставляем в силе.
    const clock = vi.spyOn(Date, 'now')
    const start = Date.now()
    try {
      for (let index = 0; index < limits.perTeacherDay.max; index++) {
        clock.mockReturnValue(start + (index + 1) * limits.perTeacherMinute.windowMs)
        expect((await post(app, path, id)).status).toBe(200)
      }
      expect(await used(feature + '/' + id)).toBe(limits.perTeacherDay.max)
      expect((await post(app, path, id)).status).toBe(429)
    } finally {
      clock.mockRestore()
    }
  })
})
