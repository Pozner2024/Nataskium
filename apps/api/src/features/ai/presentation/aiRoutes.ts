import { aiGenerateInputSchema } from '@nataskium/shared/schemas'
import { type Context, Hono } from 'hono'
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

export function makeAiRouter(deps: AiRouterDeps): Hono {
  const router = new Hono()
  const slots = makeAiSlots(deps.slotLimits)

  router.use(deps.requireAuth)

  router.post('/generate', deps.limiters.perTeacherMinute.middleware(byTeacher), async (c) => {
    const teacherId = c.get('teacherId')
    const releaseSlot = slots.tryAcquire(teacherId)
    if (releaseSlot === null) {
      throw new ServiceBusyError(deps.busyRetryAfterSeconds)
    }

    try {
      const input = await readJsonBody(c, aiGenerateInputSchema)

      const teacherQuota = deps.limiters.perTeacherDay.reserve(teacherId)
      if (!teacherQuota.allowed) {
        throw new RateLimitedError(teacherQuota.retryAfterSeconds)
      }

      const globalQuota = deps.limiters.globalDay.reserve(GLOBAL_BUDGET_KEY)
      if (!globalQuota.allowed) {
        teacherQuota.release()
        throw new RateLimitedError(globalQuota.retryAfterSeconds)
      }

      try {
        const result = await deps.generateActivity(input)
        return c.json(result, OK_STATUS)
      } catch (error) {
        if (shouldRefundQuota(error)) {
          globalQuota.release()
          teacherQuota.release()
        }
        throw error
      }
    } finally {
      releaseSlot()
    }
  })

  return router
}
