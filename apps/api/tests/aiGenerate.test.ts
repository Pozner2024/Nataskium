import { randomUUID } from 'node:crypto'
import { aiGenerateResponseSchema } from '@nataskium/shared/schemas'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { buildActivityPrompt, buildQuizPrompt, makeAiRouter, makeGenerateActivity, parseActivityOutput, parseQuizOutput } from '../src/features/ai'
import { makeTokenService } from '../src/features/auth'
import { ExternalServiceError } from '../src/shared/errors'
import type { AiProvider } from '../src/shared/application/aiProvider'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from './fakes/testApp'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })

// Тело, которое клиент начал и не дослал
function unfinishedBody() {
  let close = () => {}
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{'))
      close = () => controller.close()
    },
  })
  return { stream, close }
}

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
  it('передаёт один сигнал всему запросу и не повторяет генерацию после отмены', async () => {
    const controller = new AbortController()
    const complete = vi.fn<AiProvider['complete']>(async ({ signal }) => {
      expect(signal?.aborted).toBe(false)
      controller.abort()
      expect(signal?.aborted).toBe(true)
      return 'invalid JSON'
    })

    await expect(makeGenerateActivity({ provider: { complete } })(VALID_REQUEST, controller.signal))
      .rejects.toMatchObject({ status: 408 })
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('делает 1 повторную попытку при битом JSON и возвращает валидный результат', async () => {
    const complete = vi
      .fn<AiProvider['complete']>()
      .mockResolvedValueOnce('not json at all')
      .mockResolvedValueOnce(VALID_QUIZ_JSON)
    const generate = makeGenerateActivity({ provider: { complete } })

    const result = await generate(VALID_REQUEST)
    expect(complete).toHaveBeenCalledTimes(2)
    expect(complete.mock.calls[0]?.[0].signal).toBe(complete.mock.calls[1]?.[0].signal)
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

  it('отдаёт 502, а не 503, если провайдер ответил 200 без текста: вызов уже оплачен', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const complete = vi.fn<AiProvider['complete']>().mockRejectedValue(new ExternalServiceError('ai-provider', 200))
    const generate = makeGenerateActivity({ provider: { complete } })

    await expect(generate(VALID_REQUEST)).rejects.toMatchObject({ status: 502 })
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('отдаёт 502, если первый ответ не подошёл, а повтор закончился сбоем провайдера', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const complete = vi
      .fn<AiProvider['complete']>()
      .mockResolvedValueOnce('garbage')
      .mockRejectedValueOnce(new ExternalServiceError('ai-provider', 503))
    const generate = makeGenerateActivity({ provider: { complete } })

    await expect(generate(VALID_REQUEST)).rejects.toMatchObject({ status: 502 })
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

  it('для matching, truefalse и fillblanks генерирует валидные ответы и дедуплицирует повторы', async () => {
    const matchingRaw = JSON.stringify({
      title: 'Клетка',
      pairs: [
        { term: 'Митоз', definition: 'Деление клетки' },
        { term: 'митоз', definition: 'Повтор термина' },
        { term: 'Ядро', definition: 'Хранит ДНК' },
      ],
    })
    const matchingInput = { kind: 'matching' as const, prompt: 'Клетка', ageRange: '12-14' as const, count: 2, language: 'ru' as const }
    expect(buildActivityPrompt(matchingInput)[1]!.content).toContain('<teacher_topic>')
    const parsedMatching = parseActivityOutput(matchingRaw, matchingInput)
    expect(parsedMatching.ok).toBe(true)
    if (parsedMatching.ok && parsedMatching.data.kind === 'matching') {
      expect(parsedMatching.data.pairs).toHaveLength(2)
    }

    const tfRaw = JSON.stringify({
      title: 'Космос',
      items: [
        { statement: 'Марс — четвёртая планета от Солнца', answer: true },
        { statement: 'марс — четвёртая планета от солнца', answer: false },
        { statement: 'Луна — звезда', answer: false },
      ],
    })
    const tfInput = { kind: 'truefalse' as const, prompt: 'Космос', ageRange: '9-11' as const, count: 2, language: 'ru' as const }
    const parsedTf = parseActivityOutput(tfRaw, tfInput)
    expect(parsedTf.ok).toBe(true)
    if (parsedTf.ok && parsedTf.data.kind === 'truefalse') {
      expect(parsedTf.data.items).toHaveLength(2)
    }

    const fbRaw = JSON.stringify({
      title: 'Франция',
      text: 'Столица Франции — [Париж], река — [Сена], снова [париж].',
    })
    const fbInput = { kind: 'fillblanks' as const, prompt: 'Франция', ageRange: '9-11' as const, count: 2, language: 'ru' as const }
    const parsedFb = parseActivityOutput(fbRaw, fbInput)
    expect(parsedFb.ok).toBe(true)
    if (parsedFb.ok && parsedFb.data.kind === 'fillblanks') {
      expect(parsedFb.data.content.blanks).toEqual(['Париж', 'Сена'])
      expect(parsedFb.data.content.segments).toEqual(['Столица Франции — ', ', река — ', ', снова париж.'])
    }

    const app = createTestApp({ aiProvider: { complete: async () => matchingRaw } })
    const res = await app.request(
      '/api/ai/generate',
      { method: 'POST', headers: await authHeaders(), body: JSON.stringify(matchingInput) },
      fromIp(),
    )
    expect(res.status).toBe(200)
    expect(aiGenerateResponseSchema.parse(await res.json()).kind).toBe('matching')
  })

  it('отклоняет граничные невалидные ответы для matching, truefalse и fillblanks (дубли определений, < min, непарные скобки)', () => {
    const matchingInput = { kind: 'matching' as const, prompt: 'Клетка', ageRange: '12-14' as const, count: 2, language: 'ru' as const }
    const dupDef = JSON.stringify({
      title: 'Клетка',
      pairs: [
        { term: 'Митоз', definition: 'Деление' },
        { term: 'Мейоз', definition: 'деление' },
      ],
    })
    expect(parseActivityOutput(dupDef, matchingInput)).toEqual({ ok: false })

    const tfInput = { kind: 'truefalse' as const, prompt: 'Космос', ageRange: '9-11' as const, count: 2, language: 'ru' as const }
    const badTf = JSON.stringify({
      title: 'Космос',
      items: [
        { statement: 'Марс — планета', answer: 'yes' },
        { statement: 'Луна — спутник', answer: true },
      ],
    })
    expect(parseActivityOutput(badTf, tfInput)).toEqual({ ok: false })

    const fbInput = { kind: 'fillblanks' as const, prompt: 'Франция', ageRange: '9-11' as const, count: 2, language: 'ru' as const }
    const strayBrackets = JSON.stringify({
      title: 'Франция',
      text: 'Столица [Париж], река [Сена] и [] лишняя скобка.',
    })
    expect(parseActivityOutput(strayBrackets, fbInput)).toEqual({ ok: false })

    const tooFewBlanks = JSON.stringify({
      title: 'Франция',
      text: 'Столица [Париж].',
    })
    expect(parseActivityOutput(tooFewBlanks, fbInput)).toEqual({ ok: false })
  })

  it('парсит и дедуплицирует groupsort, балансируя обрезку сверх requestedCount', () => {
    const gsInput = { kind: 'groupsort' as const, prompt: 'Фрукты и овощи', ageRange: '6-8' as const, count: 4, language: 'ru' as const }
    const gsRaw = JSON.stringify({
      title: 'Фрукты и овощи',
      groups: [
        { name: 'Фрукты', items: ['Яблоко', 'Груша', 'Слива'] },
        { name: 'Овощи', items: ['яблоко', 'Морковь', 'Огурец'] },
      ],
    })
    const parsed = parseActivityOutput(gsRaw, gsInput)
    expect(parsed.ok).toBe(true)
    if (parsed.ok && parsed.data.kind === 'groupsort') {
      expect(parsed.data.groups).toHaveLength(2)
      const total = parsed.data.groups.reduce((sum, g) => sum + g.items.length, 0)
      expect(total).toBe(4)
      expect(parsed.data.groups.every((g) => g.items.length >= 1)).toBe(true)
    }

    const tooFewGroups = JSON.stringify({
      title: 'Только одна группа',
      groups: [{ name: 'Фрукты', items: ['Яблоко', 'Груша', 'Слива', 'Банан'] }],
    })
    expect(parseActivityOutput(tooFewGroups, gsInput)).toEqual({ ok: false })
  })

  it('парсит и очищает anagram (отбрасывает пробелы, одинаковые буквы и дубликаты)', () => {
    const anagramInput = { kind: 'anagram' as const, prompt: 'Космос', ageRange: '9-11' as const, count: 2, language: 'ru' as const }
    const raw = JSON.stringify({
      title: 'Космос',
      items: [
        { word: 'Марс', hint: 'Красная планета' },
        { word: 'марс', hint: 'Дубликат' },
        { word: 'Млечный путь', hint: 'С пробелом' },
        { word: 'ааа', hint: 'Одинаковые буквы' },
        { word: 'Луна', hint: 'Спутник Земли' },
      ],
    })
    const parsed = parseActivityOutput(raw, anagramInput)
    expect(parsed.ok).toBe(true)
    if (parsed.ok && parsed.data.kind === 'anagram') {
      expect(parsed.data.items).toEqual([
        { word: 'Марс', hint: 'Красная планета' },
        { word: 'Луна', hint: 'Спутник Земли' },
      ])
    }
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
    const providerEntered = Promise.withResolvers<void>()
    const firstReply = Promise.withResolvers<string>()
    const complete = vi
      .fn<AiProvider['complete']>()
      .mockResolvedValue(VALID_QUIZ_JSON)
      .mockImplementationOnce(() => {
        providerEntered.resolve()
        return firstReply.promise
      })
    const app = createTestApp({ aiProvider: { complete } })
    const headers = await authHeaders(randomUUID())

    const first = app.request('/api/ai/generate', { method: 'POST', headers, body: JSON.stringify(VALID_REQUEST) }, fromIp())
    try {
      // Вызов провайдера означает, что первый запрос уже занял слот.
      await expect(Promise.race([providerEntered.promise, first])).resolves.toBeUndefined()
      const second = await app.request('/api/ai/generate', { method: 'POST', headers, body: JSON.stringify(VALID_REQUEST) }, fromIp())

      expect(second.status).toBe(503)
      expect(Number(second.headers.get('retry-after'))).toBeGreaterThan(0)
    } finally {
      firstReply.resolve(VALID_QUIZ_JSON)
    }
    expect((await first).status).toBe(200)
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('недосланные тела не занимают места генерации', async () => {
    const app = createTestApp({ aiProvider: { complete: async () => VALID_QUIZ_JSON } })
    const stuck = await Promise.all(
      Array.from({ length: 12 }, async () => {
        const body = unfinishedBody()
        const init = { method: 'POST', headers: await authHeaders(randomUUID()), body: body.stream, duplex: 'half' }
        return { body, response: app.request('/api/ai/generate', init as RequestInit, fromIp()) }
      }),
    )
    try {
      const complete = await app.request(
        '/api/ai/generate',
        { method: 'POST', headers: await authHeaders(randomUUID()), body: JSON.stringify(VALID_REQUEST) },
        fromIp(),
      )
      expect(complete.status).toBe(200)
    } finally {
      stuck.forEach(({ body }) => body.close())
    }
    for (const { response } of stuck) expect((await response).status).toBe(400)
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

    // 503 не сжигает дневную квоту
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
