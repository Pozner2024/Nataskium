import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'

// Запрос дольше — ошибка, а не занятое соединение: медленный публичный запрос не держит общий пул (10 соединений)
const STATEMENT_TIMEOUT_MS = 5000
const CONNECTION_TIMEOUT_MS = 3000

export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS, statement_timeout: STATEMENT_TIMEOUT_MS }) })
}

export async function isSchemaReady(prisma: PrismaClient): Promise<boolean> {
  // Роль API не читает историю миграций. Проверяем используемые поля без чтения пользовательских строк.
  const [row] = await prisma.$queryRaw<{ ready: boolean }[]>`
    WITH required_fields AS (
      SELECT d.id, d.created_at, b.key, b.used, b.teacher_id, b.expires_at,
             r.delivery_nonce, r.delivery_at, r.delivery_locale, r.delivery_attempts,
             p.delivery_nonce, p.delivery_at, p.delivery_locale, p.delivery_attempts,
             s.baseline_completions, s.baseline_percent_sum, s.published_completions, s.published_percent_sum,
             i.baseline_attempts, i.baseline_correct, i.published_attempts, i.published_correct
      FROM pending_image_deletions d, ai_budgets b, pending_registrations r, password_resets p,
           quiz_stats s, quiz_item_stats i
      LIMIT 0
    )
    SELECT (
      (SELECT count(*) = 2 FROM pg_trigger
       WHERE tgenabled IN ('O', 'A') AND (
         (tgrelid = 'quizzes'::regclass AND tgname = 'update_quiz_revision')
         OR (tgrelid = 'quiz_images'::regclass AND tgname = 'queue_image_deletion')
       ))
      AND (SELECT count(*) = 5 FROM pg_constraint
           WHERE conrelid = 'quizzes'::regclass AND convalidated AND (
             (conname = 'quizzes_type_check' AND pg_get_constraintdef(oid) LIKE '%''puzzle''%')
             OR conname = 'quizzes_puzzle_no_grade_check'
             OR (conname = 'quizzes_puzzle_questions_check' AND pg_get_constraintdef(oid) LIKE '%''5''%')
             OR (conname = 'quizzes_intro_theme_check'
                 AND pg_get_constraintdef(oid) LIKE '%''probability-light''%'
                 AND pg_get_constraintdef(oid) LIKE '%''stereometry''%'
                 AND pg_get_constraintdef(oid) LIKE '%''mechanics''%'
                 AND pg_get_constraintdef(oid) LIKE '%''nature-of-light''%'
                 AND pg_get_constraintdef(oid) LIKE '%''universe''%'
                 AND pg_get_constraintdef(oid) LIKE '%''matrix''%'
                 AND pg_get_constraintdef(oid) LIKE '%''cube''%'
                 AND pg_get_constraintdef(oid) LIKE '%''sands-of-time''%'
                 AND pg_get_constraintdef(oid) LIKE '%''crystallization''%'
                 AND pg_get_constraintdef(oid) LIKE '%''beyond-the-page''%'
                 AND pg_get_constraintdef(oid) LIKE '%''butterfly''%'
                 AND pg_get_constraintdef(oid) LIKE '%''sunny-desk''%'
                 AND pg_get_constraintdef(oid) LIKE '%''blossom''%'
                 AND pg_get_constraintdef(oid) LIKE '%''knowledge-engine''%'
                 AND pg_get_constraintdef(oid) LIKE '%''chalkboard''%')
             OR (conname = 'quizzes_rankorder_questions_check'
                 AND pg_get_constraintdef(oid) NOT LIKE '%grading_scale%')
           ))
      AND EXISTS (SELECT 1 FROM library_groups WHERE slug = 'other')
    ) AS ready
  `
  return row?.ready === true
}
