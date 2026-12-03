import { randomUUID } from 'node:crypto'
import { aiGenerateResponseSchema } from '@nataskium/shared/schemas'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { buildQuizPrompt, makeAiRouter, makeGenerateActivity, parseQuizOutput } from '../src/features/ai'
import { makeTokenService } from '../src/features/auth'
import { ExternalServiceError } from '../src/shared/errors'
import type { AiProvider } from '../src/shared/infrastructure'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from './fakes/testApp'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })

const VALID_QUIZ_JSON = JSON.stringify({
  title: 'Фотосинтез',
  questions: [
    {
      text: 'Какой газ растения поглощают при фотосинтезе?',
      options: [
        { text: 'Углекислый газ', isCorrect: true },
        { text: 'Кислород', isCorrect: false },
        { text: 'Азот', isCorrect: false },
        { text: 'Водород', isCorrect: false },
      ],
    },
    {
      text: 'Где в клетке происходит фотосинтез?',
      options: [
        { text: 'В хлоропластах', isCorrect: true },
        { text: 'В митохондриях', isCorrect: false },
        { text: 'В рибосомах', isCorrect: false },
        { text: 'В ядре', isCorrect: false },
      ],
    },
  ],
})

const VALID_REQUEST = {
  kind: 'quiz' as const,
  prompt: 'Фотосинтез',
  ageRange: '12-14' as const,
  count: 2,
  language: 'ru' as const,
}

async function authHeaders(teacherId: string = randomUUID()) {
  return {
    origin: TEST_WEB_ORIGIN,
    'content-type': 'application/json',
    authorization: `Bearer ${await tokens.signAccessToken(teacherId)}`,
  }
}

describe('buildQuizPrompt и parseQuizOutput', () => {
  it('оборачивает пользовательский ввод в <teacher_topic> и добавляет retry-напоминание при повторе', () => {
    const first = buildQuizPrompt(VALID_REQUEST, false)
    expect(first).toHaveLength(2)
    expect(first[1]!.content).toContain('<teacher_topic>\nФотосинтез\n</teacher_topic>')
    expect(first[1]!.content).not.toContain('previous output')

    const retry = buildQuizPrompt(VALID_REQUEST, true)
    expect(retry[1]!.content).toContain('previous output')
  })

  it('вырезает <think>...</think> и markdown-ограду ```json и обрезает лишние вопросы', () => {
    const wrapped = `<think>размышления модели</think>\n\`\`\`json\n${VALID_QUIZ_JSON}\n\`\`\``
    const parsed = parseQuizOutput(wrapped, 1)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.title).toBe('Фотосинтез')
      expect(parsed.data.questions).toHaveLength(1)
      expect(parsed.data.questions[0]!.imageId).toBeNull()
    }
  })

  it('отклоняет вопросы без верного варианта или где все варианты верны', () => {
    const bad = JSON.stringify({
      title: 'Тест',
      questions: [
        {
          text: 'Вопрос',
          options: [
            { text: 'А', isCorrect: false },
            { text: 'Б', isCorrect: false },
          ],
        },
      ],
    })
    expect(parseQuizOutput(bad, 1)).toEqual({ ok: false })
  })
})

describe('makeGenerateActivity', () => {
  it('делает 1 повторную попытку при битом JSON и возвращает валидный результат', async () => {
    const complete = vi
      .fn<AiProvider['complete']>()
      .mockResolvedValueOnce('not json at all')
      .mockResolvedValueOnce(VALID_QUIZ_JSON)
    const generate = makeGenerateActivity({ provider: { complete } })

    const result = await generate(VALID_REQUEST)
    expect(complete).toHaveBeenCalledTimes(2)
    expect(result.kind).toBe('quiz')
    if (result.kind === 'quiz') {
      expect(result.questions).toHaveLength(2)
    }
  })

  it('отдаёт 502, если обе попытки вернули невалидный ответ', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const complete = vi.fn<AiProvider['complete']>().mockResolvedValue('garbage')
    const generate = makeGenerateActivity({ provider: { complete } })

    await expect(generate(VALID_REQUEST)).rejects.toMatchObject({ status: 502 })
    expect(complete).toHaveBeenCalledTimes(2)
  })

  it('маппит ExternalServiceError провайдера в 503 без повторной попытки', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const complete = vi.fn<AiProvider['complete']>().mockRejectedValue(new ExternalServiceError('ai-provider', 500))
    const generate = makeGenerateActivity({ provider: { complete } })

    await expect(generate(VALID_REQUEST)).rejects.toMatchObject({ status: 503 })
    expect(complete).toHaveBeenCalledTimes(1)
  })
})

describe('POST /api/ai/generate', () => {
  it('без Bearer-токена отвечает 401', async () => {
    const app = createTestApp()
    const res = await app.request(
      '/api/ai/generate',
      { method: 'POST', headers: { origin: TEST_WEB_ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify(VALID_REQUEST) },
      fromIp(),
    )
    expect(res.status).toBe(401)
  })

  it('при невалидном теле отвечает 400 (count > 20 для quiz)', async () => {
    const app = createTestApp({ aiProvider: { complete: async () => VALID_QUIZ_JSON } })
    const res = await app.request(
      '/api/ai/generate',
      { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ ...VALID_REQUEST, count: 21 }) },
      fromIp(),
    )
    expect(res.status).toBe(400)
  })

  it('без настроенного aiProvider отвечает 503', async () => {
    const app = createTestApp({ aiProvider: null })
    const res = await app.request(
      '/api/ai/generate',
      { method: 'POST', headers: await authHeaders(), body: JSON.stringify(VALID_REQUEST) },
      fromIp(),
    )
    expect(res.status).toBe(503)
  })

  it('для неподдерживаемого типа (matching) отвечает 501', async () => {
    const app = createTestApp({ aiProvider: { complete: async () => VALID_QUIZ_JSON } })
    const res = await app.request(
      '/api/ai/generate',
      {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ kind: 'matching', prompt: 'Клетка', ageRange: '12-14', count: 5, language: 'ru' }),
      },
      fromIp(),
    )
    expect(res.status).toBe(501)
  })

  it('при валидном запросе возвращает 200 и ответ, проходящий aiGenerateResponseSchema', async () => {
    const app = createTestApp({ aiProvider: { complete: async () => VALID_QUIZ_JSON } })
    const res = await app.request(
      '/api/ai/generate',
      { method: 'POST', headers: await authHeaders(), body: JSON.stringify(VALID_REQUEST) },
      fromIp(),
    )
    expect(res.status).toBe(200)
    const body = aiGenerateResponseSchema.parse(await res.json())
    expect(body.kind).toBe('quiz')
  })

  it('отклоняет второй одновременный запрос того же учителя с 503 и Retry-After', async () => {
    let releaseFirst: () => void = () => undefined
    const complete = vi.fn<AiProvider['complete']>(
      () => new Promise<string>((resolve) => {
        releaseFirst = () => resolve(VALID_QUIZ_JSON)
      }),
    )
    const app = createTestApp({ aiProvider: { complete } })
    const headers = await authHeaders(randomUUID())

    const first = app.request('/api/ai/generate', { method: 'POST', headers, body: JSON.stringify(VALID_REQUEST) }, fromIp())
    const second = await app.request('/api/ai/generate', { method: 'POST', headers, body: JSON.stringify(VALID_REQUEST) }, fromIp())

    expect(second.status).toBe(503)
    expect(Number(second.headers.get('retry-after'))).toBeGreaterThan(0)

    releaseFirst()
    expect((await first).status).toBe(200)
  })

  it('применяет минутный лимит (3/мин на учителя → 4-й получает 429)', async () => {
    const app = createTestApp({ aiProvider: { complete: async () => VALID_QUIZ_JSON } })
    const headers = await authHeaders(randomUUID())

    for (let i = 0; i < 3; i++) {
      const ok = await app.request('/api/ai/generate', { method: 'POST', headers, body: JSON.stringify(VALID_REQUEST) }, fromIp())
      expect(ok.status).toBe(200)
    }
    const limited = await app.request('/api/ai/generate', { method: 'POST', headers, body: JSON.stringify(VALID_REQUEST) }, fromIp())
    expect(limited.status).toBe(429)
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('возвращает дневную квоту при 501/503 и списывает при 200; глобальный лимит 429 откатывает квоту учителя', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let mode: 'ok' | 'fail' = 'fail'
    const provider: AiProvider = {
      complete: async () => {
        if (mode === 'fail') throw new ExternalServiceError('ai-provider', 503)
        return VALID_QUIZ_JSON
      },
    }
    const perTeacherMinute = createRateLimiter({ max: 10, windowMs: 60_000, maxTrackedKeys: 100 })
    const perTeacherDay = createRateLimiter({ max: 1, windowMs: 60_000, maxTrackedKeys: 100 })
    const globalDay = createRateLimiter({ max: 1, windowMs: 60_000, maxTrackedKeys: 100 })
    let currentTeacher = 'teacher-a'

    const app = new Hono()
    app.onError(makeErrorHandler(false))
    app.route(
      '/api/ai',
      makeAiRouter({
        generateActivity: makeGenerateActivity({ provider }),
        requireAuth: async (c, next) => {
          c.set('teacherId', currentTeacher)
          await next()
        },
        limiters: { perTeacherMinute, perTeacherDay, globalDay },
        slotLimits: { total: 4, perTeacher: 1 },
        busyRetryAfterSeconds: 5,
      }),
    )

    const send = (body: object) =>
      app.request('/api/ai/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

    // 501 и 503 не сжигают дневную квоту
    expect((await send({ kind: 'matching', prompt: 'Клетка', ageRange: '12-14', count: 5, language: 'ru' })).status).toBe(501)
    expect((await send(VALID_REQUEST)).status).toBe(503)

    // После восстановления провайдера тот же учитель успешно проходит
    mode = 'ok'
    expect((await send(VALID_REQUEST)).status).toBe(200)

    // Второй учитель упирается в globalDay (429), но его личная квота не списывается
    currentTeacher = 'teacher-b'
    expect((await send(VALID_REQUEST)).status).toBe(429)
    expect(perTeacherDay.isAllowed('teacher-b')).toEqual({ allowed: true })
  })
})
