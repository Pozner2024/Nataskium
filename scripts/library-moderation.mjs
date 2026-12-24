// Скрыть задание из публичной библиотеки или вернуть его по номеру из адреса /library/<номер>-….
// Ссылка учителя для его класса продолжает работать: скрывается только публичный показ
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from 'pg'

const TIMEOUT_MS = 15_000
const MAX_INTEGER = 2 ** 31 - 1
const ACTIONS = {
  show: 'SELECT public_number, title, type, is_public, deleted_at, moderation_hidden_at FROM quizzes WHERE public_number = $1',
  hide: `UPDATE quizzes SET moderation_hidden_at = COALESCE(moderation_hidden_at, now()) WHERE public_number = $1
    RETURNING public_number, title, type, is_public, deleted_at, moderation_hidden_at`,
  restore: `UPDATE quizzes SET moderation_hidden_at = NULL WHERE public_number = $1
    RETURNING public_number, title, type, is_public, deleted_at, moderation_hidden_at`,
}

const [action, rawNumber] = process.argv.slice(2)
const publicNumber = Number(rawNumber)
if (!Object.hasOwn(ACTIONS, action ?? '') || !Number.isInteger(publicNumber) || publicNumber < 1 || publicNumber > MAX_INTEGER) {
  throw new Error('Usage: node scripts/library-moderation.mjs <show|hide|restore> <library number>')
}

const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const db = new Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: TIMEOUT_MS,
  statement_timeout: TIMEOUT_MS,
})

try {
  await db.connect()
  const { rows: [quiz] } = await db.query(ACTIONS[action], [publicNumber])
  if (quiz) {
    const visible = quiz.is_public && quiz.deleted_at === null && quiz.moderation_hidden_at === null
    // Убираем управляющие символы из пользовательского названия перед выводом в терминал
    const safeTitle = String(quiz.title).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    console.info(`№${quiz.public_number} «${safeTitle}» (${quiz.type}): ${visible ? 'visible in the library' : 'not visible in the library'}`)
    console.info(`hidden by moderation: ${quiz.moderation_hidden_at?.toISOString() ?? 'no'}`)
  } else {
    console.error('Activity not found')
    process.exitCode = 1
  }
} catch {
  console.error('Cannot reach or update the database.')
  process.exitCode = 1
} finally {
  await db.end()
}
