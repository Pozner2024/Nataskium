import { randomUUID } from 'node:crypto'
import { apiErrorResponseSchema, comboResponseSchema, puzzleResponseSchema } from '@nataskium/shared/schemas'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import { quizImageKey } from '../../src/features/quiz-images'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { ExternalServiceError } from '../../src/shared/errors'
import { makeMemoryImageStorage } from '../fakes/memoryImageStorage'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
type Images = readonly [string | null, string | null]

const quizBlock = (imageId: string | null, optionImageId: string | null = null, texts = ['Париж', 'Рим']) => ({
  kind: 'quiz',
  question: {
    text: 'Столица Франции?',
    imageId,
    options: texts.map((text, index) => ({ text, isCorrect: index === 0, imageId: index === 0 ? optionImageId : null })),
  },
})

const CASES = [
  { kind: 'flippairs', base: '/api/flip-pairs', cleanup: 'Flip pairs', content: ([a, b]: Images) => ({ cards: [{ text: 'Кот', imageId: a }, { text: 'Пёс', imageId: b }] }) },
  {
    kind: 'rankorder',
    base: '/api/rank-order',
    cleanup: 'Rank order',
    content: ([a, b]: Images) => ({
      prompt: 'От Солнца',
      startLabel: 'Ближе',
      endLabel: 'Дальше',
      items: [{ text: 'Меркурий', imageId: a }, { text: 'Венера', imageId: b }, { text: 'Земля', imageId: null }],
    }),
  },
  {
    kind: 'shortanswer',
    base: '/api/short-answer',
    cleanup: 'Short answer',
    content: ([a, b]: Images) => ({
      showAnswers: false,
      gradingScale: null,
      questions: [{ text: 'Столица Франции?', imageId: a, answers: ['Париж'] }, { text: 'Столица Италии?', imageId: b, answers: ['Рим'] }],
    }),
  },
  {
    kind: 'missingletters',
    base: '/api/missing-letters',
    cleanup: 'Missing letters',
    content: ([a, b]: Images) => ({
      showAnswers: false,
      gradingScale: null,
      content: {
        format: 'words',
        answerMode: 'choices',
        items: [
          { word: 'молоко', hint: 'Напиток', imageId: a, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
          { word: 'корова', hint: 'Животное', imageId: b, gaps: [{ start: 1, end: 2, distractors: ['а', 'у'] }] },
        ],
      },
    }),
  },
  {
    kind: 'combo',
    base: '/api/combo',
    cleanup: 'Combo',
    content: ([a, b]: Images) => ({
      showAnswers: false,
      blocks: [
        quizBlock(a),
        { kind: 'shortanswer', question: { text: 'Столица Италии?', imageId: b, answers: ['Рим'] } },
      ],
    }),
  },
] as const
const PUZZLE_BASE = '/api/puzzles'

let prisma: PrismaClient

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

function setup({ withStorage = true } = {}) {
  const { storage, objects } = makeMemoryImageStorage()
  const app = createTestApp({ prisma, imageStorage: withStorage ? storage : null })

  async function addImage(teacherId: string) {
    const id = randomUUID()
    await prisma.quizImage.create({ data: { id, teacherId } })
    await storage.put(quizImageKey(id), new Uint8Array([1]), 'image/webp')
    return id
  }

  async function request(method: string, path: string, teacherId: string, body?: unknown, etag?: string) {
    const headers = new Headers({ origin: TEST_WEB_ORIGIN, authorization: `Bearer ${await tokens.signAccessToken(teacherId)}` })
    if (body !== undefined) headers.set('content-type', 'application/json')
    if (etag) headers.set('if-match', etag)
    return app.request(path, { method, headers, body: JSON.stringify(body) }, fromIp())
  }
  return { request, addImage, storage, objects }
}

async function errorOf(response: Response): Promise<string> {
  return apiErrorResponseSchema.parse(await response.json()).error
}

// Привязки картинок: id картинки → id задания
async function links(): Promise<Record<string, string | null>> {
  const rows = await prisma.quizImage.findMany({ select: { id: true, quizId: true } })
  return Object.fromEntries(rows.map(({ id, quizId }) => [id, quizId]))
}

describe.each(CASES)('Картинки: $kind', ({ base, content, cleanup }) => {
  const inputOf = (images: Images, title = 'С картинками') => ({ title, ...content(images) })

  async function seed() {
    const context = setup()
    const teacher = await createTeacher(prisma)
    const first = await context.addImage(teacher.id)
    const second = await context.addImage(teacher.id)
    const response = await context.request('POST', base, teacher.id, inputOf([first, second]))
    expect(response.status).toBe(201)
    const text = await response.text()
    const { id } = JSON.parse(text) as { id: string }
    return { ...context, teacher, first, second, text, id, path: `${base}/${id}`, etag: activityEtag(response) }
  }

  it('создание привязывает картинки и отдаёт их адреса', async () => {
    const { storage, first, second, text, id, request, path, teacher } = await seed()
    expect(await links()).toEqual({ [first]: id, [second]: id })
    for (const image of [first, second]) expect(text).toContain(storage.publicUrl(quizImageKey(image)))
    expect(await (await request('GET', path, teacher.id)).text()).toBe(text)
  })

  it('замена картинки удаляет только убранную — строку и файл', async () => {
    const { addImage, objects, request, teacher, first, second, id, path, etag } = await seed()
    const third = await addImage(teacher.id)

    const saved = await request('PATCH', path, teacher.id, inputOf([third, second]), etag)

    expect(saved.status).toBe(200)
    expect(await links()).toEqual({ [second]: id, [third]: id })
    expect(objects.has(quizImageKey(first))).toBe(false)
    expect(objects.has(quizImageKey(second))).toBe(true)
    expect(objects.has(quizImageKey(third))).toBe(true)
  })

  it('чужая картинка и картинка другого задания — 400, ничего не сохранено', async () => {
    const { addImage, objects, request, teacher, first, second, id, path, etag } = await seed()
    const stranger = await createTeacher(prisma)
    const foreign = await addImage(stranger.id)
    const own = await addImage(teacher.id)

    for (const image of [foreign, first]) {
      const response = await request('POST', base, teacher.id, inputOf([own, image]))
      expect(response.status).toBe(400)
      expect(await errorOf(response)).toBe('Unknown image')
    }
    const patched = await request('PATCH', path, teacher.id, inputOf([own, foreign], 'Новое'), etag)
    expect(patched.status).toBe(400)

    expect(await prisma.quiz.findMany({ select: { id: true, title: true } })).toEqual([{ id, title: 'С картинками' }])
    expect(await links()).toEqual({ [first]: id, [second]: id, [foreign]: null, [own]: null })
    expect(objects.size).toBe(4)
  })

  it('устаревшая ревизия — 412, картинки не тронуты', async () => {
    const { addImage, objects, request, teacher, first, second, id, path, etag } = await seed()
    expect((await request('PATCH', path, teacher.id, inputOf([first, second], 'Новое'), etag)).status).toBe(200)
    const third = await addImage(teacher.id)

    expect((await request('PATCH', path, teacher.id, inputOf([third, null]), etag)).status).toBe(412)

    expect(await links()).toEqual({ [first]: id, [second]: id, [third]: null })
    expect(objects.size).toBe(3)
  })

  it('одна картинка дважды — 400 при создании и изменении', async () => {
    const { request, teacher, first, second, id, path, etag } = await seed()
    for (const response of [
      await request('POST', base, teacher.id, inputOf([first, first])),
      await request('PATCH', path, teacher.id, inputOf([first, first]), etag),
    ]) {
      expect(response.status).toBe(400)
      expect(await errorOf(response)).toBe('Invalid request')
    }
    expect(await links()).toEqual({ [first]: id, [second]: id })
  })

  it('корзина сохраняет картинки', async () => {
    const { objects, request, teacher, first, second, id, path } = await seed()
    expect((await request('DELETE', path, teacher.id)).status).toBe(204)
    expect(await links()).toEqual({ [first]: id, [second]: id })
    expect(objects.size).toBe(2)
  })

  it('сбой хранилища при удалении файла не валит сохранение', async () => {
    const { storage, request, teacher, second, id, path, etag } = await seed()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(storage, 'remove').mockRejectedValue(new ExternalServiceError('memory-storage', null))

    expect((await request('PATCH', path, teacher.id, inputOf([null, second]), etag)).status).toBe(200)

    expect(await links()).toEqual({ [second]: id })
    expect(log).toHaveBeenCalledWith(`${cleanup} image cleanup failed`, 'ExternalServiceError')
  })

  it('без хранилища: с картинкой — 503 раньше проверки раздела, без картинок — 201', async () => {
    const { request } = setup({ withStorage: false })
    const teacher = await createTeacher(prisma)
    const response = await request('POST', base, teacher.id, { ...inputOf([randomUUID(), null]), group: 'no-such-group' })
    expect(response.status).toBe(503)
    expect(await errorOf(response)).toBe('Image storage is unavailable')
    expect((await request('POST', base, teacher.id, inputOf([null, null]))).status).toBe(201)
  })
})

describe('Картинки: missingletters, смена формата', () => {
  it('слова → текст: все картинки отвязаны и удалены', async () => {
    const { base, content } = CASES[3]
    const { request, addImage, objects } = setup()
    const teacher = await createTeacher(prisma)
    const images = [await addImage(teacher.id), await addImage(teacher.id)] as const
    const created = await request('POST', base, teacher.id, { title: 'Слова', ...content(images) })
    expect(created.status).toBe(201)
    const { id } = (await created.json()) as { id: string }
    const gaps = [{ start: 1, end: 2, distractors: ['а'] }, { start: 3, end: 4, distractors: ['а'] }]
    const text = { format: 'text', answerMode: 'choices', text: 'молоко', gaps }

    const saved = await request('PATCH', `${base}/${id}`, teacher.id, { title: 'Текст', showAnswers: false, gradingScale: null, content: text }, activityEtag(created))

    expect(saved.status).toBe(200)
    expect(await links()).toEqual({})
    expect(objects.size).toBe(0)
  })
})

describe('Картинки: combo, блоки', () => {
  const BASE = '/api/combo'
  const inputOf = (blocks: object[]) => ({ title: 'Комбо', showAnswers: false, blocks })

  it('картинки всех видов блоков привязаны, отданы с адресами и удаляются вместе с блоком', async () => {
    const { request, addImage, objects, storage } = setup()
    const teacher = await createTeacher(prisma)
    const images: string[] = []
    for (let i = 0; i < 5; i++) images.push(await addImage(teacher.id))
    const [question, option, short, letters, order] = images as [string, string, string, string, string]
    const quiz = quizBlock(question, option)
    const trueFalse = { kind: 'truefalse', item: { statement: 'Земля круглая', answer: true } }
    const blocks = [
      quiz,
      trueFalse,
      { kind: 'shortanswer', question: { text: 'Столица Италии?', imageId: short, answers: ['Рим'] } },
      { kind: 'anagram', item: { word: 'Париж', hint: 'Столица' } },
      {
        kind: 'missingletters',
        answerMode: 'choices',
        item: { word: 'молоко', hint: 'Напиток', imageId: letters, gaps: [{ start: 1, end: 2, distractors: ['а'] }] },
      },
      {
        kind: 'rankorder',
        content: {
          prompt: 'От Солнца',
          startLabel: 'Ближе',
          endLabel: 'Дальше',
          items: [{ text: 'Меркурий', imageId: order }, { text: 'Венера', imageId: null }, { text: 'Земля', imageId: null }],
        },
      },
    ]
    const created = await request('POST', BASE, teacher.id, inputOf(blocks))
    expect(created.status).toBe(201)
    // Сырое тело, а не результат parse: схема молча отбросила бы лишние поля
    const body = (await created.json()) as { id: string; blocks: unknown }
    expect(comboResponseSchema.safeParse(body).success).toBe(true)
    const withUrls: unknown = JSON.parse(JSON.stringify(blocks), (_key, value: unknown) => {
      if (typeof value !== 'object' || value === null || !('imageId' in value)) return value
      return { ...value, imageUrl: typeof value.imageId === 'string' ? storage.publicUrl(quizImageKey(value.imageId)) : null }
    })
    expect(body.blocks).toEqual(withUrls)
    expect(await links()).toEqual(Object.fromEntries(images.map((image) => [image, body.id])))

    const saved = await request('PATCH', `${BASE}/${body.id}`, teacher.id, inputOf([quiz, trueFalse]), activityEtag(created))

    expect(saved.status).toBe(200)
    expect(await links()).toEqual({ [question]: body.id, [option]: body.id })
    expect([...objects.keys()].sort()).toEqual([question, option].map(quizImageKey).sort())
  })

  it('одинаковые варианты: сохранить нельзя, но старое задание с ними открывается', async () => {
    const { request } = setup()
    const teacher = await createTeacher(prisma)
    const other = { kind: 'anagram', item: { word: 'Париж', hint: 'Столица' } }
    const duplicate = [quizBlock(null, null, ['Париж', 'Париж']), other]
    expect((await request('POST', BASE, teacher.id, inputOf(duplicate))).status).toBe(400)

    const created = await request('POST', BASE, teacher.id, inputOf([quizBlock(null), other]))
    const { id } = (await created.json()) as { id: string }
    await prisma.quiz.update({ where: { id }, data: { questions: duplicate } })
    const read = await request('GET', `${BASE}/${id}`, teacher.id)
    expect(read.status).toBe(200)
    expect((await request('PATCH', `${BASE}/${id}`, teacher.id, inputOf(duplicate), activityEtag(read))).status).toBe(400)
  })
})

describe('Картинки: puzzle', () => {
  const inputOf = (imageId: string, title = 'Пазл') => ({ title, content: { imageId, size: 3 } })

  it('поля ответа, откат при чужой картинке и при устаревшей ревизии', async () => {
    const { request, addImage, objects, storage } = setup()
    const teacher = await createTeacher(prisma)
    const stranger = await createTeacher(prisma)
    const [first, second, foreign] = [await addImage(teacher.id), await addImage(teacher.id), await addImage(stranger.id)]
    const created = await request('POST', PUZZLE_BASE, teacher.id, inputOf(first))
    expect(created.status).toBe(201)
    const etag = activityEtag(created)
    const body = (await created.json()) as { id: string }
    expect(puzzleResponseSchema.safeParse(body).success).toBe(true)
    expect(Object.keys(body).sort()).toEqual([
      'content', 'createdAt', 'gradingScale', 'group', 'id', 'imageUrl', 'introTheme', 'joinCode', 'shareToken', 'showAnswers', 'timer',
      'title', 'updatedAt',
    ])
    expect(body).toMatchObject({ imageUrl: storage.publicUrl(quizImageKey(first)) })
    const path = `${PUZZLE_BASE}/${body.id}`

    expect(await errorOf(await request('PATCH', path, teacher.id, inputOf(foreign, 'Новое'), etag))).toBe('Unknown image')
    expect(await prisma.quiz.findMany({ select: { title: true } })).toEqual([{ title: 'Пазл' }])
    expect((await request('PATCH', path, teacher.id, inputOf(first, 'Новое'), etag)).status).toBe(200)
    expect((await request('PATCH', path, teacher.id, inputOf(second), etag)).status).toBe(412)
    expect(await links()).toEqual({ [first]: body.id, [second]: null, [foreign]: null })
    expect(objects.size).toBe(3)
  })

  it('сохранённый пазл без хранилища: чтение и изменение — 503, запись цела', async () => {
    const { request, addImage } = setup()
    const teacher = await createTeacher(prisma)
    const image = await addImage(teacher.id)
    const created = await request('POST', PUZZLE_BASE, teacher.id, inputOf(image))
    const { id } = (await created.json()) as { id: string }
    const offline = setup({ withStorage: false })
    const path = `${PUZZLE_BASE}/${id}`
    expect((await offline.request('GET', path, teacher.id)).status).toBe(503)
    expect((await offline.request('PATCH', path, teacher.id, inputOf(image, 'Новое'), activityEtag(created))).status).toBe(503)
    expect(await prisma.quiz.findMany({ select: { title: true } })).toEqual([{ title: 'Пазл' }])
  })

  it('без хранилища — 503 раньше проверки раздела; неизвестный раздел — 400', async () => {
    const teacher = await createTeacher(prisma)
    const body = { ...inputOf(randomUUID()), group: 'no-such-group' }
    const response = await setup({ withStorage: false }).request('POST', PUZZLE_BASE, teacher.id, body)
    expect(response.status).toBe(503)
    expect(await errorOf(response)).toBe('Image storage is unavailable')
    expect(await errorOf(await setup().request('POST', PUZZLE_BASE, teacher.id, body))).toBe('Unknown group')
  })
})
