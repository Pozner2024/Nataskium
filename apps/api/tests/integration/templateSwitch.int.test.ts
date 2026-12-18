import { randomBytes, randomUUID } from 'node:crypto'
import {
  MAX_QUIZZES_PER_TEACHER,
  activityStatsResponseSchema,
  compatibleTemplatesResponseSchema,
  convertActivityResponseSchema,
  libraryTakeResponseSchema,
  playActivityResponseSchema,
  playShortAnswerCheckResponseSchema,
  playShortAnswerFinishResponseSchema,
  quizResponseSchema,
  type QuizInput,
} from '@nataskium/shared/schemas'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { ExternalServiceError } from '../../src/shared/errors'
import type { ImageStorage } from '../../src/shared/infrastructure'
import { makeMemoryImageStorage } from '../fakes/memoryImageStorage'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const IMAGE_BODY = new Uint8Array([9, 8, 7])
const imageKey = (imageId: string) => `quiz-images/${imageId}.webp`

const QUIZ_INPUT: QuizInput = {
  title: 'Слова для переключения',
  showAnswers: true,
  shuffleQuestions: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'limit', seconds: 300 },
  introTheme: 'nataskium-day',
  questions: [
    {
      text: 'Белый напиток',
      imageId: null,
      options: [
        { text: 'молоко', isCorrect: true, imageId: null },
        { text: 'вода', isCorrect: false, imageId: null },
      ],
    },
    {
      text: 'Даёт молоко',
      imageId: null,
      options: [
        { text: 'корова', isCorrect: true, imageId: null },
        { text: 'лошадь', isCorrect: false, imageId: null },
      ],
    },
    {
      text: 'Серая птица',
      imageId: null,
      options: [
        { text: 'ворона', isCorrect: true, imageId: null },
        { text: 'синица', isCorrect: false, imageId: null },
      ],
    },
  ],
}

let prisma: PrismaClient
let imageStorage: ImageStorage | null = null

async function authHeaders(teacherId: string): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await tokens.signAccessToken(teacherId)}` }
}

function send(
  app: ReturnType<typeof createTestApp>,
  method: string,
  path: string,
  options: { headers?: Record<string, string>; body?: unknown } = {},
) {
  const headers: Record<string, string> = { origin: TEST_WEB_ORIGIN, ...options.headers }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  return app.request(
    path,
    { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) },
    fromIp(),
  )
}

async function createQuizViaApi(
  app: ReturnType<typeof createTestApp>,
  teacherId: string,
  input: QuizInput = QUIZ_INPUT,
) {
  const res = await send(app, 'POST', '/api/quizzes', {
    headers: await authHeaders(teacherId),
    body: input,
  })
  expect(res.status).toBe(201)
  return quizResponseSchema.parse(await res.json()).quiz
}

async function seedQuizWithImages(
  storage: ReturnType<typeof makeMemoryImageStorage> | null,
  teacherId: string,
) {
  const img1 = randomUUID()
  const img2 = randomUUID()
  const quiz = await prisma.quiz.create({
    data: {
      teacherId,
      type: 'quiz',
      shareToken: randomBytes(16).toString('base64url'),
      joinCode: String(100000 + Math.floor(Math.random() * 899999)),
      title: 'С картинками',
      showAnswers: true,
      shuffleQuestions: false,
      gradingScale: 'five',
      groupSlug: 'other',
      timerMode: 'none',
      timeLimitSeconds: null,
      introTheme: 'nataskium-night',
      isPublic: true,
      questions: [
        {
          text: 'Белый напиток',
          imageId: img1,
          options: [
            { text: 'молоко', isCorrect: true, imageId: null },
            { text: 'вода', isCorrect: false, imageId: null },
          ],
        },
        {
          text: 'Даёт молоко',
          imageId: img2,
          options: [
            { text: 'корова', isCorrect: true, imageId: null },
            { text: 'лошадь', isCorrect: false, imageId: null },
          ],
        },
        {
          text: 'Серая птица',
          imageId: null,
          options: [
            { text: 'ворона', isCorrect: true, imageId: null },
            { text: 'синица', isCorrect: false, imageId: null },
          ],
        },
      ],
    },
  })
  for (const id of [img1, img2]) {
    await prisma.quizImage.create({ data: { id, teacherId, quizId: quiz.id } })
    await storage?.storage.put(imageKey(id), IMAGE_BODY, 'image/webp')
  }
  return { quiz, imageIds: [img1, img2] as const }
}

async function fillTeacherQuizzes(teacherId: string, count: number) {
  await prisma.quiz.createMany({
    data: Array.from({ length: count }, (_, idx) => ({
      teacherId,
      shareToken: randomBytes(16).toString('base64url'),
      joinCode: String(200000 + idx),
      title: `Лимит ${idx}`,
      showAnswers: true,
      gradingScale: null,
      isPublic: false,
      questions: [],
    })),
  })
}

beforeAll(async () => {
  prisma = await createTestPrisma()
})

beforeEach(async () => {
  await truncateAll(prisma)
  imageStorage = null
})

afterEach(() => {
  vi.restoreAllMocks()
})

afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

describe('Интеграция: /api/play/:shareToken с ?template= (ADR-0023)', () => {
  it('гость и чужой учитель не получают compatibleTemplates/originalType, а ?template= возвращает 404', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const quiz = await createQuizViaApi(app, owner.id)
    const otherAuth = await authHeaders(other.id)

    const guestGet = await send(app, 'GET', `/api/play/${quiz.shareToken}`)
    expect(guestGet.status).toBe(200)
    const guestBody = playActivityResponseSchema.parse(await guestGet.json())
    expect(guestBody.originalType).toBeUndefined()
    expect(guestBody.compatibleTemplates).toBeUndefined()

    const foreignGet = await send(app, 'GET', `/api/play/${quiz.shareToken}`, { headers: otherAuth })
    expect(foreignGet.status).toBe(200)
    const foreignBody = playActivityResponseSchema.parse(await foreignGet.json())
    expect(foreignBody.originalType).toBeUndefined()
    expect(foreignBody.compatibleTemplates).toBeUndefined()

    // Переключение для гостя и чужого учителя — 404
    expect((await send(app, 'GET', `/api/play/${quiz.shareToken}?template=shortanswer`)).status).toBe(404)
    expect(
      (await send(app, 'GET', `/api/play/${quiz.shareToken}?template=shortanswer`, { headers: otherAuth })).status,
    ).toBe(404)
    expect(
      (
        await send(app, 'POST', `/api/play/${quiz.shareToken}/short-answer/check?template=shortanswer`, {
          body: { version: '2026-12-14T00:00:00.000Z', questionIndex: 0, answer: 'молоко' },
        })
      ).status,
    ).toBe(404)
  })

  it('владелец получает originalType + compatibleTemplates, проходит переключённый шаблон (GET → check → finish) без записи статистики, а без переключения статистика пишется', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const quiz = await createQuizViaApi(app, owner.id)
    const ownerAuth = await authHeaders(owner.id)

    // 1. GET оригинала владельцем содержит originalType и compatibleTemplates
    const origRes = await send(app, 'GET', `/api/play/${quiz.shareToken}`, { headers: ownerAuth })
    expect(origRes.status).toBe(200)
    const origPayload = playActivityResponseSchema.parse(await origRes.json())
    expect(origPayload.type).toBe('quiz')
    expect(origPayload.originalType).toBe('quiz')
    expect(origPayload.compatibleTemplates).toContain('shortanswer')
    expect(origPayload.compatibleTemplates).toContain('matching')

    // 2. Переключение на shortanswer: GET → check → finish
    const switchedGet = await send(app, 'GET', `/api/play/${quiz.shareToken}?template=shortanswer`, {
      headers: ownerAuth,
    })
    expect(switchedGet.status).toBe(200)
    const switchedPayload = playActivityResponseSchema.parse(await switchedGet.json())
    expect(switchedPayload.type).toBe('shortanswer')
    expect(switchedPayload.originalType).toBe('quiz')
    if (switchedPayload.type !== 'shortanswer') throw new Error('Expected shortanswer')
    expect(switchedPayload.questions).toHaveLength(3)

    const checkRes = await send(
      app,
      'POST',
      `/api/play/${quiz.shareToken}/short-answer/check?template=shortanswer`,
      {
        headers: ownerAuth,
        body: { version: switchedPayload.version, questionIndex: 0, answer: 'молоко' },
      },
    )
    expect(checkRes.status).toBe(200)
    expect(playShortAnswerCheckResponseSchema.parse(await checkRes.json())).toEqual({
      correct: true,
      correctAnswer: 'молоко',
    })

    const finishRes = await send(
      app,
      'POST',
      `/api/play/${quiz.shareToken}/short-answer/finish?template=shortanswer`,
      {
        headers: ownerAuth,
        body: { version: switchedPayload.version, answers: ['молоко', 'корова', 'ворона'] },
      },
    )
    expect(finishRes.status).toBe(200)
    const finishBody = playShortAnswerFinishResponseSchema.parse(await finishRes.json())
    expect(finishBody.result.percent).toBe(100)

    // 3. Статистика ADR-0022 НЕ обновилась после переключённого прохождения
    expect(await prisma.quizStats.count({ where: { quizId: quiz.id } })).toBe(0)
    expect(await prisma.quizItemStat.count({ where: { quizId: quiz.id } })).toBe(0)

    // 3б. Гость не может вызвать POST .../finish?template=... на ссылке учителя → 404
    const guestFinishRes = await send(
      app,
      'POST',
      `/api/play/${quiz.shareToken}/short-answer/finish?template=shortanswer`,
      { body: { version: switchedPayload.version, answers: ['молоко', 'корова', 'ворона'] } },
    )
    expect(guestFinishRes.status).toBe(404)

    // 4. Прохождение оригинала без ?template= обновляет статистику
    if (origPayload.type !== 'quiz') throw new Error('Expected quiz')
    const origFinish = await send(app, 'POST', `/api/play/${quiz.shareToken}/finish`, {
      body: { version: origPayload.quiz.version, answers: [[0], [0], [0]] },
    })
    expect(origFinish.status).toBe(200)

    const statsRes = await send(app, 'GET', `/api/quizzes/${quiz.id}/stats`, { headers: ownerAuth })
    expect(statsRes.status).toBe(200)
    const stats = activityStatsResponseSchema.parse(await statsRes.json())
    expect(stats).toMatchObject({ completions: 0, averagePercent: null, items: [] })
    expect(await prisma.quizStats.findUnique({ where: { quizId: quiz.id }, select: { completions: true } }))
      .toEqual({ completions: 1 })
  })

  it('невалидный ?template= → 400; несовместимый шаблон или несоответствие эндпоинта check/finish → 404', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const quiz = await createQuizViaApi(app, owner.id)
    const ownerAuth = await authHeaders(owner.id)

    expect(
      (await send(app, 'GET', `/api/play/${quiz.shareToken}?template=unknown`, { headers: ownerAuth })).status,
    ).toBe(400)

    expect(
      (await send(app, 'GET', `/api/play/${quiz.shareToken}?template=rankorder`, { headers: ownerAuth })).status,
    ).toBe(404)
    expect(
      (await send(app, 'GET', `/api/play/${quiz.shareToken}?template=combo`, { headers: ownerAuth })).status,
    ).toBe(404)

    // Несоответствие эндпоинта: /anagram/check с ?template=shortanswer и /short-answer/check без ?template=
    expect(
      (
        await send(app, 'POST', `/api/play/${quiz.shareToken}/anagram/check?template=shortanswer`, {
          headers: ownerAuth,
          body: { version: '2026-12-14T00:00:00.000Z', index: 0, answer: 'молоко' },
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await send(app, 'POST', `/api/play/${quiz.shareToken}/short-answer/check`, {
          headers: ownerAuth,
          body: { version: '2026-12-14T00:00:00.000Z', questionIndex: 0, answer: 'молоко' },
        })
      ).status,
    ).toBe(404)
  })
})

describe('Интеграция: /api/library/play/:number с ?template=', () => {
  it('работает без авторизации, возвращает originalType + compatibleTemplates и проходит переключённый шаблон (GET → check → finish)', async () => {
    const app = createTestApp({ prisma })
    const author = await createTeacher(prisma)
    const quiz = await createQuizViaApi(app, author.id)
    const updated = await prisma.quiz.update({
      where: { id: quiz.id },
      data: { isPublic: true },
      select: { publicNumber: true },
    })
    const num = updated.publicNumber

    const origRes = await send(app, 'GET', `/api/library/play/${num}`)
    expect(origRes.status).toBe(200)
    const origBody = playActivityResponseSchema.parse(await origRes.json())
    expect(origBody.originalType).toBe('quiz')
    expect(origBody.compatibleTemplates).toContain('shortanswer')

    const switchedRes = await send(app, 'GET', `/api/library/play/${num}?template=shortanswer`)
    expect(switchedRes.status).toBe(200)
    const switchedBody = playActivityResponseSchema.parse(await switchedRes.json())
    expect(switchedBody.type).toBe('shortanswer')
    expect(switchedBody.originalType).toBe('quiz')
    if (switchedBody.type !== 'shortanswer') throw new Error('Expected shortanswer')

    const checkRes = await send(app, 'POST', `/api/library/play/${num}/short-answer/check?template=shortanswer`, {
      body: { version: switchedBody.version, questionIndex: 1, answer: 'корова' },
    })
    expect(checkRes.status).toBe(200)
    expect(playShortAnswerCheckResponseSchema.parse(await checkRes.json()).correct).toBe(true)

    const finishRes = await send(app, 'POST', `/api/library/play/${num}/short-answer/finish?template=shortanswer`, {
      body: { version: switchedBody.version, answers: ['молоко', 'корова', 'ворона'] },
    })
    expect(finishRes.status).toBe(200)
    expect(playShortAnswerFinishResponseSchema.parse(await finishRes.json()).result.percent).toBe(100)

    // Невалидный и несовместимый template
    expect((await send(app, 'GET', `/api/library/play/${num}?template=bogus`)).status).toBe(400)
    expect((await send(app, 'GET', `/api/library/play/${num}?template=rankorder`)).status).toBe(404)
  })
})

describe('Интеграция: /api/quizzes/:id/compatible-templates и /api/quizzes/:id/convert', () => {
  it('без токена — 401; чужое, удалённое и невалидный UUID — 404', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const quiz = await createQuizViaApi(app, owner.id)
    const ownerAuth = await authHeaders(owner.id)
    const otherAuth = await authHeaders(other.id)

    expect((await send(app, 'GET', `/api/quizzes/${quiz.id}/compatible-templates`)).status).toBe(401)
    expect((await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, { body: { targetType: 'matching' } })).status).toBe(401)

    // Чужой учитель → 404
    expect((await send(app, 'GET', `/api/quizzes/${quiz.id}/compatible-templates`, { headers: otherAuth })).status).toBe(404)
    expect(
      (
        await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
          headers: otherAuth,
          body: { targetType: 'matching' },
        })
      ).status,
    ).toBe(404)

    // Невалидный UUID → 404
    expect((await send(app, 'GET', '/api/quizzes/not-a-uuid/compatible-templates', { headers: ownerAuth })).status).toBe(404)
    expect(
      (
        await send(app, 'POST', '/api/quizzes/not-a-uuid/convert', {
          headers: ownerAuth,
          body: { targetType: 'matching' },
        })
      ).status,
    ).toBe(404)

    // Удалённое в корзину задание → 404
    await send(app, 'DELETE', `/api/quizzes/${quiz.id}`, { headers: ownerAuth })
    expect((await send(app, 'GET', `/api/quizzes/${quiz.id}/compatible-templates`, { headers: ownerAuth })).status).toBe(404)
    expect(
      (
        await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
          headers: ownerAuth,
          body: { targetType: 'matching' },
        })
      ).status,
    ).toBe(404)
  })

  it('создаёт скрытую копию (isPublic=false), переносит folderId, сбрасывает настройки для flippairs, отвергает тот же/несовместимый тип и лимит 100', async () => {
    const app = createTestApp({ prisma })
    const owner = await createTeacher(prisma)
    const ownerAuth = await authHeaders(owner.id)
    const quiz = await createQuizViaApi(app, owner.id)

    const folder = await prisma.folder.create({ data: { teacherId: owner.id, name: 'Папка 1' } })
    await prisma.quiz.update({ where: { id: quiz.id }, data: { folderId: folder.id } })

    const compatRes = await send(app, 'GET', `/api/quizzes/${quiz.id}/compatible-templates`, { headers: ownerAuth })
    expect(compatRes.status).toBe(200)
    const compat = compatibleTemplatesResponseSchema.parse(await compatRes.json())
    expect(compat.compatibleTemplates).toContain('flippairs')

    // Тот же тип и несовместимый → 400
    expect(
      (
        await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
          headers: ownerAuth,
          body: { targetType: 'quiz' },
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
          headers: ownerAuth,
          body: { targetType: 'rankorder' },
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
          headers: ownerAuth,
          body: { targetType: 'matching', extra: true },
        })
      ).status,
    ).toBe(400)

    // Конвертация в flippairs: скрытая копия, папка сохранена, настройки оценки/showAnswers сброшены
    const convertRes = await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
      headers: ownerAuth,
      body: { targetType: 'flippairs' },
    })
    expect(convertRes.status).toBe(201)
    const converted = convertActivityResponseSchema.parse(await convertRes.json())
    expect(converted.type).toBe('flippairs')

    const copy = await prisma.quiz.findUniqueOrThrow({ where: { id: converted.quizId } })
    expect(copy).toMatchObject({
      teacherId: owner.id,
      type: 'flippairs',
      isPublic: false,
      folderId: folder.id,
      showAnswers: false,
      gradingScale: null,
      customGradingScale: null,
      title: QUIZ_INPUT.title,
      timerMode: 'limit',
      timeLimitSeconds: 300,
      introTheme: 'nataskium-day',
    })

    // Лимит 100 заданий → 409 (у учителя уже 2 задания, докидываем ещё 98)
    await fillTeacherQuizzes(owner.id, MAX_QUIZZES_PER_TEACHER - 2)
    const limitRes = await send(app, 'POST', `/api/quizzes/${quiz.id}/convert`, {
      headers: ownerAuth,
      body: { targetType: 'matching' },
    })
    expect(limitRes.status).toBe(409)
  })

  it.each([
    ['flippairs', 'flip-pairs'],
    ['missingletters', 'missing-letters'],
    ['quiz', 'quizzes'],
  ] as const)('оба пути конвертации в %s привязывают новые изображения к владельцу копии', async (targetType, route) => {
    const owner = await createTeacher(prisma)
    const taker = await createTeacher(prisma)
    const memory = makeMemoryImageStorage()
    const { quiz, imageIds } = await seedQuizWithImages(memory, owner.id)
    const app = createTestApp({ prisma, imageStorage: memory.storage })
    if (targetType === 'quiz') {
      await prisma.quiz.update({ where: { id: quiz.id }, data: {
        type: 'shortanswer',
        questions: QUIZ_INPUT.questions.map((question, index) => ({
          text: question.text,
          imageId: imageIds[index] ?? null,
          answers: question.options.filter((option) => option.isCorrect).map((option) => option.text),
        })),
      } })
    }
    const original = await prisma.quiz.findUniqueOrThrow({ where: { id: quiz.id }, select: { questions: true } })
    const copiedImageIds = new Set<string>()
    const paths = [
      { path: `/api/quizzes/${quiz.id}/convert`, teacherId: owner.id },
      { path: `/api/library/${quiz.publicNumber}/take`, teacherId: taker.id },
    ]
    for (const { path, teacherId } of paths) {
      const headers = await authHeaders(teacherId)
      const result = await send(app, 'POST', path, { headers, body: { targetType } })
      expect(result.status).toBe(201)
      const { quizId, type } = convertActivityResponseSchema.parse(await result.json())
      expect(type).toBe(targetType)
      const copy = await prisma.quiz.findUniqueOrThrow({ where: { id: quizId } })
      const rows = await prisma.quizImage.findMany({ where: { quizId }, select: { id: true, teacherId: true } })
      expect(copy).toMatchObject({ type: targetType, teacherId, isPublic: false })
      expect(rows).toHaveLength(imageIds.length)
      const editor = await send(app, 'GET', `/api/${route}/${quizId}`, { headers })
      expect(editor.status).toBe(200)
      const body = await editor.text()
      for (const row of rows) {
        expect(row.teacherId).toBe(teacherId)
        expect(imageIds).not.toContain(row.id)
        expect(copiedImageIds.has(row.id)).toBe(false)
        copiedImageIds.add(row.id)
        expect(body).toContain(memory.storage.publicUrl(imageKey(row.id)))
        expect(memory.objects.get(imageKey(row.id))?.body).toEqual(IMAGE_BODY)
      }
    }
    expect(await prisma.quiz.findUniqueOrThrow({ where: { id: quiz.id }, select: { questions: true } })).toEqual(original)
    for (const id of imageIds) expect(memory.objects.has(imageKey(id))).toBe(true)
  })

  it('глубокое копирование картинок, 503 при imageStorage=null и откат + 503 при ошибке S3', async () => {
    const owner = await createTeacher(prisma)
    const ownerAuth = await authHeaders(owner.id)
    const memory = makeMemoryImageStorage()
    const { quiz, imageIds } = await seedQuizWithImages(memory, owner.id)

    // 1. Без imageStorage → 503, копия не создана
    const appNoStorage = createTestApp({ prisma, imageStorage: null })
    const noStorageRes = await send(appNoStorage, 'POST', `/api/quizzes/${quiz.id}/convert`, {
      headers: ownerAuth,
      body: { targetType: 'shortanswer' },
    })
    expect(noStorageRes.status).toBe(503)
    expect(await prisma.quiz.count({ where: { teacherId: owner.id } })).toBe(1)

    // 2. С imageStorage → 201, новые строки QuizImage и файлы в S3, исходник не тронут
    imageStorage = memory.storage
    const appWithStorage = createTestApp({ prisma, imageStorage })
    const okRes = await send(appWithStorage, 'POST', `/api/quizzes/${quiz.id}/convert`, {
      headers: ownerAuth,
      body: { targetType: 'shortanswer' },
    })
    expect(okRes.status).toBe(201)
    const created = convertActivityResponseSchema.parse(await okRes.json())
    const copiedImages = await prisma.quizImage.findMany({ where: { quizId: created.quizId } })
    expect(copiedImages).toHaveLength(2)
    for (const img of copiedImages) {
      expect(imageIds).not.toContain(img.id)
      expect(memory.objects.has(imageKey(img.id))).toBe(true)
    }

    // 3. Ошибка S3 при копировании второй картинки → откат новых строк/файлов и статус 503
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const countBefore = await prisma.quiz.count({ where: { teacherId: owner.id } })
    const filesBefore = memory.objects.size
    const imagesBefore = await prisma.quizImage.count()
    let copyCalls = 0
    const failingStorage: ImageStorage = {
      ...memory.storage,
      async copy(fromKey, toKey) {
        copyCalls += 1
        if (copyCalls === 2) throw new ExternalServiceError('s3', 502)
        await memory.storage.copy(fromKey, toKey)
      },
    }
    const appFailingS3 = createTestApp({ prisma, imageStorage: failingStorage })
    const failRes = await send(appFailingS3, 'POST', `/api/quizzes/${quiz.id}/convert`, {
      headers: ownerAuth,
      body: { targetType: 'shortanswer' },
    })
    expect(await prisma.quiz.count({ where: { teacherId: owner.id } })).toBe(countBefore)
    expect(await prisma.quizImage.count()).toBe(imagesBefore)
    expect(memory.objects.size).toBe(filesBefore)
    expect(failRes.status).toBe(503)
  })
})

describe('Интеграция: POST /api/library/:number/take с обратной совместимостью и { targetType }', () => {
  it('без тела копирует в исходном типе, с { targetType } конвертирует в скрытую копию, отклоняет несовместимый (400) и лимит (409)', async () => {
    const app = createTestApp({ prisma })
    const author = await createTeacher(prisma)
    const taker = await createTeacher(prisma)
    const takerAuth = await authHeaders(taker.id)

    const source = await createQuizViaApi(app, author.id)
    const { publicNumber } = await prisma.quiz.update({
      where: { id: source.id },
      data: { isPublic: true },
      select: { publicNumber: true },
    })

    // 1. Без тела (обратная совместимость)
    const directRes = await send(app, 'POST', `/api/library/${publicNumber}/take`, { headers: takerAuth })
    expect(directRes.status).toBe(201)
    const direct = libraryTakeResponseSchema.parse(await directRes.json())
    expect(direct.type).toBe('quiz')
    expect((await prisma.quiz.findUniqueOrThrow({ where: { id: direct.quizId } })).isPublic).toBe(false)

    // 2. С { targetType: 'shortanswer' }
    const convertedRes = await send(app, 'POST', `/api/library/${publicNumber}/take`, {
      headers: takerAuth,
      body: { targetType: 'shortanswer' },
    })
    expect(convertedRes.status).toBe(201)
    const converted = libraryTakeResponseSchema.parse(await convertedRes.json())
    expect(converted.type).toBe('shortanswer')
    const convertedRow = await prisma.quiz.findUniqueOrThrow({ where: { id: converted.quizId } })
    expect(convertedRow.type).toBe('shortanswer')
    expect(convertedRow.isPublic).toBe(false)

    // 3. Несовместимый targetType → 400
    expect(
      (
        await send(app, 'POST', `/api/library/${publicNumber}/take`, {
          headers: takerAuth,
          body: { targetType: 'rankorder' },
        })
      ).status,
    ).toBe(400)

    // 4. Лишнее поле в теле → 400
    expect(
      (
        await send(app, 'POST', `/api/library/${publicNumber}/take`, {
          headers: takerAuth,
          body: { targetType: 'matching', extra: true },
        })
      ).status,
    ).toBe(400)

    // 5. Лимит 100 заданий → 409
    await fillTeacherQuizzes(taker.id, MAX_QUIZZES_PER_TEACHER - 2)
    expect(
      (
        await send(app, 'POST', `/api/library/${publicNumber}/take`, {
          headers: takerAuth,
          body: { targetType: 'matching' },
        })
      ).status,
    ).toBe(409)
  })
})
