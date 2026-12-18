import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from 'pg'

// Историческая миграция 20261211215000 нумерует старые записи из двух конечных пулов.
const LEGACY_CAPACITY = 9_000 + 90_000
const TIMEOUT_MS = 15_000

// Тот же источник подключения, что и в apps/api/prisma7.config.ts.
const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const db = new Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: TIMEOUT_MS,
  statement_timeout: TIMEOUT_MS,
})

async function checkLegacyQuizzes() {
  const { rows } = await db.query(`
    SELECT to_regclass('public.quizzes') IS NOT NULL AS existing,
      EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'quizzes' AND column_name = 'join_code') AS migrated
  `)
  if (!rows[0].existing || rows[0].migrated) return

  const count = await db.query('SELECT count(*)::int AS total FROM (SELECT 1 FROM public.quizzes LIMIT $1) AS q', [LEGACY_CAPACITY + 1])
  if (count.rows[0].total > LEGACY_CAPACITY) {
    console.error('Migration blocked: more than 99000 legacy quizzes. See docs/architecture.md (Миграция кодов входа для старой БД).')
    process.exitCode = 1
  }
}

try {
  await db.connect()
  await checkLegacyQuizzes()
} catch {
  console.error('Cannot verify the target database before migration.')
  process.exitCode = 1
} finally {
  await db.end()
}
