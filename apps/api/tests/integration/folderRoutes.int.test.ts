import { MAX_FOLDERS_PER_TEACHER } from '@nataskium/shared/schemas'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { makeTokenService } from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { TEST_ENV, createTestApp, fromIp } from '../fakes/testApp'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })

describe('POST /api/folders', () => {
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

  async function setupTeacher() {
    const app = createTestApp({ prisma })
    const { id } = await createTeacher(prisma)
    const headers = { Authorization: `Bearer ${await tokens.signAccessToken(id)}`, 'Content-Type': 'application/json' }
    const createFolder = (name: string) => app.request('/api/folders', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name }),
    }, fromIp())
    return { teacherId: id, createFolder }
  }

  it('при одном свободном месте создаёт только одну из двух папок одновременно', async () => {
    const { teacherId, createFolder } = await setupTeacher()
    await prisma.folder.createMany({
      data: Array.from({ length: MAX_FOLDERS_PER_TEACHER - 1 }, (_, i) => ({ teacherId, name: `Папка ${i}` })),
    })

    const responses = await Promise.all([createFolder('Алгебра'), createFolder('Геометрия')])
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409])
    expect(await prisma.folder.count({ where: { teacherId } })).toBe(MAX_FOLDERS_PER_TEACHER)
  })

  it('возвращает 401 с действующим токеном удалённого учителя', async () => {
    const { teacherId, createFolder } = await setupTeacher()
    await prisma.teacher.delete({ where: { id: teacherId } })

    const response = await createFolder('Геометрия')
    expect(response.status).toBe(401)
    expect(await prisma.folder.count({ where: { teacherId } })).toBe(0)
  })
})
