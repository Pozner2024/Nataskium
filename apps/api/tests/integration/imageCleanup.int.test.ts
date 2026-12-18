import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createImageCleanup } from '../../src/app'
import { makeTokenService } from '../../src/features/auth'
import { deleteTeacherRows } from '../../src/features/auth/infrastructure/teacherRepository'
import { quizImageKey } from '../../src/features/quiz-images'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { makeMemoryImageStorage } from '../fakes/memoryImageStorage'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag } from './activityRevisionFixtures'
import { createTeacher, fromNow, hours } from './authFixtures'
import { createTestPrisma, truncateAll, nextTestJoinCode } from './testDatabase'

const SHARE_TOKEN_BYTES = 16
const BODY = new Uint8Array([1, 2, 3])
const RECONCILE = { reconcileStorage: true }

let prisma: PrismaClient
let memory: ReturnType<typeof makeMemoryImageStorage>

async function createQuiz(teacherId: string) {
  return prisma.quiz.create({
    data: { teacherId, title: 'Q', shareToken: randomBytes(SHARE_TOKEN_BYTES).toString('base64url'), joinCode: nextTestJoinCode(), questions: [] },
  })
}

// Как загрузка: файл, затем строка; возраст файла и строки одинаковый
async function createImage(teacherId: string, options: { quizId?: string; ageMs: number }): Promise<string> {
  const id = randomUUID()
  const key = quizImageKey(id)
  await memory.storage.put(key, BODY, 'image/webp')
  memory.modifiedAt.set(key, fromNow(-options.ageMs))
  await prisma.quizImage.create({ data: { id, teacherId, quizId: options.quizId ?? null, createdAt: fromNow(-options.ageMs) } })
  return id
}

beforeAll(async () => {
  prisma = await createTestPrisma()
})

beforeEach(async () => {
  await truncateAll(prisma)
  memory = makeMemoryImageStorage()
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

function activitiesWithImage(imageId: string) {
  const title = 'Задание'
  const graded = { title, showAnswers: false, gradingScale: null }
  const question = {
    text: 'Какое животное изображено?',
    imageId,
    options: [
      { text: 'Кот', isCorrect: true, imageId: null },
      { text: 'Пёс', isCorrect: false, imageId: null },
    ],
  }
  return {
    quizzes: { ...graded, questions: [question] },
    'flip-pairs': { title, cards: [{ text: 'Кот', imageId }, { text: 'Пёс', imageId: null }] },
    'rank-order': {
      title, prompt: 'По удалённости от Солнца', startLabel: 'Ближе', endLabel: 'Дальше',
      items: [{ text: 'Меркурий', imageId }, { text: 'Венера', imageId: null }, { text: 'Земля', imageId: null }],
    },
    'short-answer': { ...graded, questions: [{ text: 'Сладкий продукт?', imageId, answers: ['сахар'] }] },
    'missing-letters': {
      ...graded,
      content: {
        format: 'words', answerMode: 'choices',
        items: [
          { word: 'молоко', hint: 'Белый напиток', imageId, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
          { word: 'берёза', hint: '', imageId: null, gaps: [{ start: 3, end: 4, distractors: ['е', 'о'] }] },
        ],
      },
    },
    combo: { title, showAnswers: false, blocks: [{ kind: 'quiz', question }, { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } }] },
  }
}

describe('createImageCleanup на настоящей базе', () => {
  it.each(['quizzes', 'flip-pairs', 'rank-order', 'short-answer', 'missing-letters', 'combo'] as const)(
    '%s: картинка переживает корзину, очистку, восстановление и повторное сохранение до окончательного удаления',
    async (kind) => {
      const teacher = await createTeacher(prisma)
      const imageId = await createImage(teacher.id, { ageMs: hours(48) })
      const key = quizImageKey(imageId)
      const app = createTestApp({ prisma, imageStorage: memory.storage })
      const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
      const authorization = `Bearer ${await tokens.signAccessToken(teacher.id)}`
      const call = (method: string, path: string, body?: unknown, ifMatch?: string) =>
        app.request(path, {
          method,
          headers: { origin: TEST_WEB_ORIGIN, authorization, ...(body ? { 'content-type': 'application/json' } : {}), ...(ifMatch ? { 'if-match': ifMatch } : {}) },
          body: body === undefined ? undefined : JSON.stringify(body),
        }, fromIp())
      const input = activitiesWithImage(imageId)[kind]
      expect((await call('POST', `/api/${kind}`, input)).status).toBe(201)
      const { id, shareToken } = await prisma.quiz.findFirstOrThrow({ where: { teacherId: teacher.id }, select: { id: true, shareToken: true } })
      const path = `/api/${kind}/${id}`
      expect((await call('DELETE', path)).status).toBe(204)
      expect((await call('GET', `/api/play/${shareToken}`)).status).toBe(404)
      await createImageCleanup(prisma, memory.storage, RECONCILE)()
      expect(await prisma.quizImage.findUnique({ where: { id: imageId } })).toMatchObject({ quizId: id })
      expect(memory.objects.has(key)).toBe(true)

      expect((await call('POST', `/api/quizzes/${id}/restore`)).status).toBe(204)
      const restored = await call('GET', path)
      expect(restored.status).toBe(200)
      expect(await restored.text()).toContain(memory.storage.publicUrl(key))
      expect((await call('PATCH', path, input, activityEtag(restored))).status).toBe(200)

      expect((await call('DELETE', path)).status).toBe(204)
      expect((await call('DELETE', `/api/quizzes/${id}/permanent`)).status).toBe(204)
      expect(await prisma.pendingImageDeletion.count({ where: { id: imageId } })).toBe(1)
      await createImageCleanup(prisma, memory.storage, { reconcileStorage: false })()
      expect(memory.objects.has(key)).toBe(false)
      expect(await prisma.pendingImageDeletion.count()).toBe(0)
    },
  )

  it('предпросмотр сверки не исполняет удаление из очереди и не чистит старые загрузки', async () => {
    const teacher = await createTeacher(prisma)
    const orphan = await createImage(teacher.id, { ageMs: hours(48) })
    const queued = await createImage(teacher.id, { ageMs: hours(48) })
    await prisma.quizImage.delete({ where: { id: queued } })
    await createImageCleanup(prisma, memory.storage, { reconcileStorage: 'preview' })()
    expect(await prisma.pendingImageDeletion.count({ where: { id: queued } })).toBe(1)
    expect(await prisma.quizImage.count({ where: { id: orphan } })).toBe(1)
    expect(memory.objects.has(quizImageKey(queued))).toBe(true)
    expect(memory.objects.has(quizImageKey(orphan))).toBe(true)
  })

  it('удаление аккаунта учителя + очистка → в хранилище нет его файлов, чужие на месте', async () => {
    const teacher = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const quiz = await createQuiz(teacher.id)
    const otherQuiz = await createQuiz(other.id)
    const attached = await createImage(teacher.id, { quizId: quiz.id, ageMs: hours(48) })
    const detached = await createImage(teacher.id, { ageMs: hours(25) })
    const otherAttached = await createImage(other.id, { quizId: otherQuiz.id, ageMs: hours(48) })

    await prisma.$transaction((tx) => deleteTeacherRows(tx, teacher.id, teacher.email))
    await createImageCleanup(prisma, memory.storage, RECONCILE)()

    expect(memory.objects.has(quizImageKey(attached))).toBe(false)
    expect(memory.objects.has(quizImageKey(detached))).toBe(false)
    expect(memory.objects.has(quizImageKey(otherAttached))).toBe(true)
    expect(await prisma.quizImage.count({ where: { id: otherAttached } })).toBe(1)
  })

  it('неприкреплённая 25 ч назад — удалены строка и файл; 1 ч назад и прикреплённая — на месте', async () => {
    const teacher = await createTeacher(prisma)
    const quiz = await createQuiz(teacher.id)
    const old = await createImage(teacher.id, { ageMs: hours(25) })
    const fresh = await createImage(teacher.id, { ageMs: hours(1) })
    const attached = await createImage(teacher.id, { quizId: quiz.id, ageMs: hours(48) })

    await createImageCleanup(prisma, memory.storage, RECONCILE)()

    expect(await prisma.quizImage.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).toEqual(
      [{ id: fresh }, { id: attached }].sort((a, b) => a.id.localeCompare(b.id)),
    )
    expect(memory.objects.has(quizImageKey(old))).toBe(false)
    expect(memory.objects.has(quizImageKey(fresh))).toBe(true)
    expect(memory.objects.has(quizImageKey(attached))).toBe(true)
  })

  it('файл без строки: старше 24 ч удаляется, свежий (идёт загрузка) остаётся', async () => {
    const teacher = await createTeacher(prisma)
    const quiz = await createQuiz(teacher.id)
    await createImage(teacher.id, { quizId: quiz.id, ageMs: hours(48) })
    const staleKey = quizImageKey(randomUUID())
    const uploadingKey = quizImageKey(randomUUID())
    await memory.storage.put(staleKey, BODY, 'image/webp')
    memory.modifiedAt.set(staleKey, fromNow(-hours(25)))
    await memory.storage.put(uploadingKey, BODY, 'image/webp')

    await createImageCleanup(prisma, memory.storage, RECONCILE)()

    expect(memory.objects.has(staleKey)).toBe(false)
    expect(memory.objects.has(uploadingKey)).toBe(true)
  })

  it('без хранилища удаляет только старые неприкреплённые строки', async () => {
    const teacher = await createTeacher(prisma)
    const old = randomUUID()
    const fresh = randomUUID()
    await prisma.quizImage.create({ data: { id: old, teacherId: teacher.id, createdAt: fromNow(-hours(25)) } })
    await prisma.quizImage.create({ data: { id: fresh, teacherId: teacher.id } })

    await createImageCleanup(prisma, null, RECONCILE)()

    expect(await prisma.quizImage.findMany({ select: { id: true } })).toEqual([{ id: fresh }])
  })

  it('сверка выключена: файл без строки остаётся, осиротевшая строка и её файл удаляются', async () => {
    const teacher = await createTeacher(prisma)
    const orphan = await createImage(teacher.id, { ageMs: hours(25) })
    const strayKey = quizImageKey(randomUUID())
    await memory.storage.put(strayKey, BODY, 'image/webp')
    memory.modifiedAt.set(strayKey, fromNow(-hours(25)))

    await createImageCleanup(prisma, memory.storage, { reconcileStorage: false })()

    expect(memory.objects.has(strayKey)).toBe(true)
    expect(memory.objects.has(quizImageKey(orphan))).toBe(false)
    expect(await prisma.quizImage.count()).toBe(0)
  })

  it('повтор после отказа S3 удаляет файлы последнего учителя без сверки бакета', async () => {
    const teacher = await createTeacher(prisma)
    const image = await createImage(teacher.id, { ageMs: hours(1) })
    await prisma.teacher.delete({ where: { id: teacher.id } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(memory.storage, 'remove').mockRejectedValueOnce(new Error('offline'))
    const options = { reconcileStorage: false }
    await createImageCleanup(prisma, memory.storage, options)()
    expect(await prisma.pendingImageDeletion.count()).toBe(1)
    expect(memory.objects.has(quizImageKey(image))).toBe(true)
    await createImageCleanup(prisma, memory.storage, options)()
    expect(await prisma.pendingImageDeletion.count()).toBe(0)
    expect(memory.objects.has(quizImageKey(image))).toBe(false)
  })

  it('предохранитель: пустая quiz_images — сверка не удаляет ни одного файла', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const strayKey = quizImageKey(randomUUID())
    await memory.storage.put(strayKey, BODY, 'image/webp')
    memory.modifiedAt.set(strayKey, fromNow(-hours(25)))

    await createImageCleanup(prisma, memory.storage, RECONCILE)()

    expect(memory.objects.has(strayKey)).toBe(true)
  })
})
