import { aiGenerateInputSchema } from '@nataskium/shared/schemas'
import { type Context, Hono } from 'hono'
import { withAiBudget } from '../../../shared/application/aiBudget'
import { AppError, RateLimitedError, ServiceBusyError } from '../../../shared/errors'
import { readJsonBody } from '../../../shared/utils'
import type { AiRouterDeps } from '../types'
import { makeAiSlots } from './aiSlots'

export const AI_ROUTES_BASE_PATH = '/api/ai'

const OK_STATUS = 200
const NOT_IMPLEMENTED_STATUS = 501
const SERVICE_UNAVAILABLE_STATUS = 503
const GLOBAL_BUDGET_KEY = 'global'

const byTeacher = (c: Context) => c.get('teacherId')

function shouldRefundQuota(error: unknown): boolean {
  return error instanceof AppError && (error.status === NOT_IMPLEMENTED_STATUS || error.status === SERVICE_UNAVAILABLE_STATUS)
}

function reserveLocalDay(limiters: AiRouterDeps['limiters'], teacherId: string) {
  const personal = limiters.perTeacherDay.reserve(teacherId)
  if (!personal.allowed) throw new RateLimitedError(personal.retryAfterSeconds)
  const global = limiters.globalDay.reserve(GLOBAL_BUDGET_KEY)
  if (!global.allowed) {
    personal.release()
    throw new RateLimitedError(global.retryAfterSeconds)
  }
  return () => {
    global.release()
    personal.release()
  }
}

export function makeAiRouter(deps: AiRouterDeps): Hono {
  const router = new Hono()
  const slots = makeAiSlots(deps.slotLimits)

  router.use(deps.requireAuth)

  router.post('/generate', deps.limiters.perTeacherMinute.middleware(byTeacher), async (c) => {
    const teacherId = c.get('teacherId')
    // Тело — до слота: иначе недосланный запрос держал бы общий слот до таймаута сервера
    const input = await readJsonBody(c, aiGenerateInputSchema)
    const releaseSlot = slots.tryAcquire(teacherId)
    if (releaseSlot === null) {
      throw new ServiceBusyError(deps.busyRetryAfterSeconds)
    }

    try {
      // Локальное суточное окно после перезапуска не совпадает с окном PostgreSQL.
      const result = await withAiBudget({
        reserveBudget: deps.reserveBudget,
        teacherId,
        releaseLocal: deps.reserveBudget ? undefined : reserveLocalDay(deps.limiters, teacherId),
        signal: c.req.raw.signal,
        shouldRefund: shouldRefundQuota,
      }, (signal) => deps.generateActivity(input, signal))
      return c.json(result, OK_STATUS)
    } finally {
      releaseSlot()
    }
  })

  return router
}
