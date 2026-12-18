import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createImageCleanup } from '../../src/app'
import { makeImageWrites, quizImageKey } from '../../src/features/quiz-images'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { isSchemaReady } from '../../src/shared/infrastructure'
import { makeMemoryImageStorage } from '../fakes/memoryImageStorage'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const QUEUE_SIZE = 1001
const NO_RECONCILIATION = { reconcileStorage: false } as const
let prisma: PrismaClient

beforeAll(async () => { prisma = await createTestPrisma() })
beforeEach(async () => { await truncateAll(prisma) })
afterEach(() => { vi.restoreAllMocks() })
afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

describe('защита файлов при сбоях загрузки и удаления', () => {
  it('проверяет доступность схемы и снимает резерв одновременно с созданием строки', async () => {
    expect(await isSchemaReady(prisma)).toBe(true)
    const writes = makeImageWrites(prisma)
    const teacher = await createTeacher(prisma)
    const id = randomUUID()
    await writes.reserve(id)
    expect(await writes.create(id, teacher.id)).toEqual({ id })
    expect(await prisma.pendingImageDeletion.count()).toBe(0)
    expect(await prisma.quizImage.count()).toBe(1)
  })

  it('убирает незавершённую загрузку после истечения резерва даже при пустой таблице', async () => {
    const memory = makeMemoryImageStorage()
    const cleanup = createImageCleanup(prisma, memory.storage, NO_RECONCILIATION)
    const writes = makeImageWrites(prisma)
    const id = randomUUID()
    const key = quizImageKey(id)
    await writes.reserve(id)
    await memory.storage.put(key, new Uint8Array([1]), 'image/webp')
    await cleanup()
    expect(memory.objects.has(key)).toBe(true)
    await prisma.pendingImageDeletion.update({ where: { id }, data: { createdAt: new Date(0) } })
    await cleanup()
    expect(memory.objects.has(key)).toBe(false)
    expect(await prisma.pendingImageDeletion.count()).toBe(0)
    const teacher = await createTeacher(prisma)
    await expect(writes.create(id, teacher.id)).rejects.toThrow('reservation expired')
    expect(await prisma.quizImage.count()).toBe(0)
  })

  it('частичный сбой первой партии не блокирует остальные ключи и следующую партию', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const ids = Array.from({ length: QUEUE_SIZE }, () => randomUUID()).sort()
    const failed = ids[0]!
    await prisma.pendingImageDeletion.createMany({ data: ids.map((id) => ({ id })) })
    const memory = makeMemoryImageStorage()
    const removed = new Set<string>()
    memory.storage.removeWithFailures = async (keys) => {
      for (const key of keys) if (key !== quizImageKey(failed)) removed.add(key)
      return keys.filter((key) => key === quizImageKey(failed))
    }
    await createImageCleanup(prisma, memory.storage, NO_RECONCILIATION)()
    expect(removed.size).toBe(QUEUE_SIZE - 1)
    expect(await prisma.pendingImageDeletion.findMany({ select: { id: true } })).toEqual([{ id: failed }])
  })
})
