import { randomUUID } from 'node:crypto'
import { libraryListResponseSchema, playPuzzleResponseSchema, puzzleResponseSchema } from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import { quizImageKey } from '../../src/features/quiz-images'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { makeMemoryImageStorage } from '../fakes/memoryImageStorage'
import { TEST_ENV, TEST_WEB_ORIGIN, createTestApp, fromIp } from '../fakes/testApp'
import { activityEtag } from './activityRevisionFixtures'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
const BASE = '/api/puzzles'
let prisma: PrismaClient

beforeAll(async () => { prisma = await createTestPrisma() })
beforeEach(async () => { await truncateAll(prisma) })
afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

function setup() {
  const { storage, objects } = makeMemoryImageStorage()
  const app = createTestApp({ prisma, imageStorage: storage })

  async function addImage(teacherId: string) {
    const id = randomUUID()
    await prisma.quizImage.create({ data: { id, teacherId } })
    await storage.put(quizImageKey(id), new Uint8Array([1]), 'image/webp')
    return id
  }

  async function request(method: string, path: string, teacherId?: string, body?: unknown, etag?: string) {
    const headers = new Headers({ origin: TEST_WEB_ORIGIN })
    if (body !== undefined) headers.set('content-type', 'application/json')
    if (teacherId) headers.set('authorization', `Bearer ${await tokens.signAccessToken(teacherId)}`)
    if (etag) headers.set('if-match', etag)
    return app.request(path, { method, headers, body: JSON.stringify(body) }, fromIp())
  }
  return { request, addImage, storage, objects }
}

describe('Пазлы', () => {
  it.each([2, 5])('сохраняет пазл со стороной %i и меняет картинку и размер с проверкой версии', async (size) => {
    const { request, addImage, storage, objects } = setup()
    const { id } = await createTeacher(prisma)
    const first = await addImage(id)
    const second = await addImage(id)
    const input = { title: 'Планеты', content: { imageId: first, size } }
    const created = await request('POST', BASE, id, input)
    expect(created.status).toBe(201)
    const puzzle = puzzleResponseSchema.parse(await created.json())
    expect(puzzle.content.size).toBe(size)
    expect(puzzle.imageUrl).toBe(storage.publicUrl(quizImageKey(first)))
    await expect(prisma.quiz.update({
      where: { id: puzzle.id },
      data: { questions: { ...input.content, size: 6 } },
    })).rejects.toThrow('quizzes_puzzle_questions_check')
    const path = `${BASE}/${puzzle.id}`
    const read = await request('GET', path, id)
    expect(activityEtag(read)).toBe(activityEtag(created))
    const nextSize = size === 5 ? 4 : 5
    const next = { ...input, content: { imageId: second, size: nextSize } }
    expect((await request('PATCH', path, id, next)).status).toBe(428)
    const saved = await request('PATCH', path, id, next, activityEtag(read))
    expect(saved.status).toBe(200)
    expect((await request('PATCH', path, id, input, activityEtag(read))).status).toBe(412)
    expect(objects.has(quizImageKey(first))).toBe(false)
    expect(await prisma.quizImage.findUnique({ where: { id: second } })).toMatchObject({ quizId: puzzle.id })

    const imageUrl = storage.publicUrl(quizImageKey(second))
    const { quizzes } = libraryListResponseSchema.parse(await (await request('GET', '/api/library?type=puzzle')).json())
    expect(quizzes).toMatchObject([{ type: 'puzzle', graded: false, questionCount: nextSize ** 2, thumbnail: { type: 'puzzle', imageUrl } }])
    const routes = [`/api/play/${puzzle.shareToken}`, `/api/library/play/${quizzes[0]!.number}`]
    for (const route of routes) {
      const play = await request('GET', route)
      expect(play.status).toBe(200)
      expect(playPuzzleResponseSchema.parse(await play.json())).toMatchObject({ size: nextSize, imageUrl })
    }

    expect((await request('DELETE', path, id)).status).toBe(204)
    for (const route of routes) expect((await request('GET', route)).status).toBe(404)
    expect(objects.has(quizImageKey(second))).toBe(true)
  })

  it('защищает чужое задание и откатывает создание с чужой картинкой', async () => {
    const { request, addImage } = setup()
    const author = await createTeacher(prisma)
    const other = await createTeacher(prisma)
    const input = { title: 'Горы', content: { imageId: await addImage(author.id), size: 3 } }
    expect((await request('POST', BASE, undefined, input)).status).toBe(401)
    expect((await request('POST', BASE, other.id, input)).status).toBe(400)
    expect(await prisma.quiz.count()).toBe(0)
    const created = await request('POST', BASE, author.id, input)
    const puzzle = puzzleResponseSchema.parse(await created.json())
    const path = `${BASE}/${puzzle.id}`
    expect((await request('GET', path, other.id)).status).toBe(404)
    expect((await request('PATCH', path, other.id, input, activityEtag(created))).status).toBe(404)
    expect((await request('DELETE', path, other.id)).status).toBe(404)
    expect((await request('GET', path, author.id)).status).toBe(200)
  })

  it('при копировании с токеном удалённого учителя убирает только новый файл', async () => {
    const { request, addImage, objects } = setup()
    const author = await createTeacher(prisma)
    const imageId = await addImage(author.id)
    const created = await request('POST', BASE, author.id, { title: 'Горы', content: { imageId, size: 3 } })
    expect(created.status).toBe(201)
    const { quizzes } = libraryListResponseSchema.parse(await (await request('GET', '/api/library?type=puzzle')).json())
    const copy = await request('POST', `/api/library/${quizzes[0]!.number}/take`, randomUUID())
    expect(copy.status).toBe(401)
    expect([...objects.keys()]).toEqual([quizImageKey(imageId)])
  })
})
