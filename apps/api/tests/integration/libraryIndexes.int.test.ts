import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { createTeacher } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

let prisma: PrismaClient | undefined

async function explainWithIndexScan(sql: string): Promise<string> {
  if (prisma === undefined) throw new Error('Test Prisma client is not initialized')
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL enable_seqscan = off')
    const rows = await tx.$queryRawUnsafe<{ 'QUERY PLAN': string }[]>(`EXPLAIN ${sql}`)
    return rows.map((row) => row['QUERY PLAN']).join('\n')
  })
}

const QUIZ_COUNT = 3000
const DELETED_EVERY = 100

// ANALYZE пустой таблицы оставляет статистику прошлых тестов: без удалённых заданий в ней планировщик берёт другой индекс.
// Данные задают её заново: много живых заданий и редкие удалённые
async function seedQuizzesWithRareDeleted(client: PrismaClient): Promise<void> {
  const { id } = await createTeacher(client)
  const questions = JSON.stringify([
    {
      text: 'Столица Франции?',
      imageId: null,
      options: [{ text: 'Париж', isCorrect: true, imageId: null }, { text: 'Рим', isCorrect: false, imageId: null }],
    },
  ])
  await client.$executeRaw`
    INSERT INTO quizzes (id, teacher_id, title, share_token, join_code, questions, updated_at, deleted_at)
    SELECT gen_random_uuid(), ${id}::uuid, 'Задание', 'token-' || n, (10000 + n)::text, ${questions}::jsonb, now(),
      CASE WHEN n % ${DELETED_EVERY}::int = 0 THEN now() - interval '1 day' END
    FROM generate_series(1, ${QUIZ_COUNT}::int) AS n
  `
  await client.$executeRawUnsafe('ANALYZE quizzes')
}

beforeAll(async () => {
  prisma = await createTestPrisma()
  await truncateAll(prisma)
  await prisma.$executeRawUnsafe('ANALYZE quizzes, pending_registrations')
})

afterAll(async () => {
  if (prisma !== undefined) await truncateAll(prisma)
  await prisma?.$disconnect()
})

describe('индексы библиотеки и фоновых очисток', () => {
  it('созданы 5 новых индексов и удалены 2 устаревших полных индекса', async () => {
    const rows = await prisma!.$queryRaw<{ indexname: string }[]>`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN ('quizzes', 'pending_registrations')
    `
    const names = new Set(rows.map((row) => row.indexname))

    expect(names.has('quizzes_public_created_at_idx')).toBe(true)
    expect(names.has('quizzes_public_group_created_at_idx')).toBe(true)
    expect(names.has('quizzes_public_type_created_at_idx')).toBe(true)
    expect(names.has('quizzes_deleted_at_idx')).toBe(true)
    expect(names.has('pending_registrations_expires_at_idx')).toBe(true)

    expect(names.has('quizzes_group_slug_created_at_idx')).toBe(false)
    expect(names.has('quizzes_type_created_at_idx')).toBe(false)
  })

  it('планировщик использует частичный индекс для основного списка библиотеки и курсора без Sort', async () => {
    const plan = await explainWithIndexScan(`
      SELECT id FROM quizzes
      WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL
        AND (created_at, public_number) < (now(), 100)
      ORDER BY created_at DESC, public_number DESC
      LIMIT 24
    `)

    expect(plan).toContain('Index Scan using quizzes_public_created_at_idx')
    expect(plan).not.toContain('Sort')
  })

  it('планировщик использует частичный индекс для фильтра библиотеки по разделу и курсора без Sort', async () => {
    const plan = await explainWithIndexScan(`
      SELECT id FROM quizzes
      WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL
        AND group_slug = 'math'
        AND (created_at, public_number) < (now(), 100)
      ORDER BY created_at DESC, public_number DESC
      LIMIT 24
    `)

    expect(plan).toContain('Index Scan using quizzes_public_group_created_at_idx')
    expect(plan).not.toContain('Sort')
  })

  it('планировщик использует частичный индекс для фильтра библиотеки по типу и курсора без Sort', async () => {
    const plan = await explainWithIndexScan(`
      SELECT id FROM quizzes
      WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL
        AND type = 'quiz'
        AND (created_at, public_number) < (now(), 100)
      ORDER BY created_at DESC, public_number DESC
      LIMIT 24
    `)

    expect(plan).toContain('Index Scan using quizzes_public_type_created_at_idx')
    expect(plan).not.toContain('Sort')
  })

  it('планировщик использует индекс для очистки просроченных pending_registrations', async () => {
    const plan = await explainWithIndexScan(`
      SELECT id FROM pending_registrations
      WHERE expires_at < now()
    `)

    expect(plan).toContain('pending_registrations_expires_at_idx')
  })

  it('планировщик использует частичный индекс для очистки корзины по deleted_at', async () => {
    await seedQuizzesWithRareDeleted(prisma!)
    const plan = await explainWithIndexScan(`
      SELECT id FROM quizzes
      WHERE deleted_at < now()
    `)

    expect(plan).toContain('quizzes_deleted_at_idx')
  })
})
