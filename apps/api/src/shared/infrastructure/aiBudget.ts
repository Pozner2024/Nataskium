import { z } from 'zod'
import type { PrismaClient } from '../../generated/prisma/client'
import type { ReserveAiBudget } from '../application/aiBudget'
import { RateLimitedError, UnauthorizedError } from '../errors'
import { isForeignKeyViolation } from './prismaErrors'

type BudgetLimits = {
  globalDay: { max: number }
  perTeacherDay: { max: number }
  guestGlobalDay?: { max: number }
}

const SECONDS_PER_DAY = 24 * 60 * 60
const MS_PER_SECOND = 1000

// У $queryRaw адаптер PostgreSQL оборачивает нарушение FK в P2010, а не в обычный P2003.
const rawTeacherForeignKeyError = z.object({
  code: z.literal('P2010'),
  meta: z.object({
    driverAdapterError: z.object({
      cause: z.object({
        originalCode: z.literal('23503'),
        constraint: z.object({ index: z.literal('ai_budgets_teacher_id_fkey') }),
      }),
    }),
  }),
})

// Без IP, текста и истории запросов. При перезапуске процесса остаётся тот же суточный бюджет.
export function makeAiBudget(prisma: PrismaClient, feature: string, limits: BudgetLimits): ReserveAiBudget {
  return async (teacherId) => {
    const counters = [
      { key: feature, max: limits.globalDay.max, owner: null },
      {
        key: feature + '/' + (teacherId ?? 'guest'),
        max: teacherId ? limits.perTeacherDay.max : (limits.guestGlobalDay?.max ?? 0),
        owner: teacherId ?? null,
      },
    ]
    const reservations: Array<{ key: string; expiresAt: Date }> = []
    try {
      await prisma.$transaction(async (tx) => {
        for (const { key, max, owner } of counters) {
          if (!max) throw new RateLimitedError(SECONDS_PER_DAY)
          const [row] = await tx.$queryRaw<Array<{ expiresAt: Date }>>`
            INSERT INTO ai_budgets (key, teacher_id, expires_at, used)
            VALUES (${key}, ${owner}::uuid, date_trunc('milliseconds', now()) + interval '24 hours', 1)
            ON CONFLICT (key) DO UPDATE SET
              used = CASE WHEN ai_budgets.expires_at <= now() THEN 1 ELSE ai_budgets.used + 1 END,
              expires_at = CASE WHEN ai_budgets.expires_at <= now() THEN EXCLUDED.expires_at ELSE ai_budgets.expires_at END
            WHERE ai_budgets.used < ${max} OR ai_budgets.expires_at <= now()
            RETURNING expires_at AS "expiresAt"
          `
          if (!row) {
            const remaining = await tx.aiBudget.findUniqueOrThrow({ where: { key } })
            throw new RateLimitedError(Math.max(1, Math.ceil((remaining.expiresAt.getTime() - Date.now()) / MS_PER_SECOND)))
          }
          reservations.push({ key, expiresAt: row.expiresAt })
        }
      })
    } catch (error) {
      if (isForeignKeyViolation(error) || rawTeacherForeignKeyError.safeParse(error).success) throw new UnauthorizedError()
      throw error
    }
    async function release() {
      await prisma.aiBudget.updateMany({
        where: { OR: reservations, used: { gt: 0 } },
        data: { used: { decrement: 1 } },
      })
    }

    // Повторный вызов не должен вернуть квоту другого запроса, даже если первый ещё выполняется.
    let refund: Promise<void> | undefined
    return () => (refund ??= release())
  }
}
