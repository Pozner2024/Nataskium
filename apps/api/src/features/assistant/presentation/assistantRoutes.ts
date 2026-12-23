import { assistantAskInputSchema } from '@nataskium/shared/schemas'
import { Hono } from 'hono'
import { withAiBudget } from '../../../shared/application/aiBudget'
import { AppError, RateLimitedError, ServiceBusyError } from '../../../shared/errors'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import type { AssistantLimiters, AssistantRouterDeps } from '../types'
import { makeAssistantSlots } from './assistantSlots'

export const ASSISTANT_ROUTES_BASE_PATH = '/api/assistant'

const OK_STATUS = 200
const FORBIDDEN_STATUS = 403
const SERVICE_UNAVAILABLE_STATUS = 503
const GLOBAL_BUDGET_KEY = 'global'
const GUEST_GLOBAL_BUDGET_KEY = 'guest-global'

type Caller = { kind: 'teacher'; id: string } | { kind: 'guest'; ip: string }

function shouldRefundQuota(error: unknown): boolean {
  return error instanceof AppError && error.status === SERVICE_UNAVAILABLE_STATUS
}

function reserveAll(checks: ReadonlyArray<{ limiter: RateLimiter; key: string }>): () => void {
  const releases: Array<() => void> = []

  for (const { limiter, key } of checks) {
    const reservation = limiter.reserve(key)
    if (!reservation.allowed) {
      for (const release of releases) release()
      throw new RateLimitedError(reservation.retryAfterSeconds)
    }
    releases.push(reservation.release)
  }

  return () => {
    for (const release of releases) release()
  }
}

function reserveLocalQuotas(limiters: AssistantLimiters, caller: Caller, persistentDay: boolean) {
  if (caller.kind === 'teacher') {
    if (persistentDay) return undefined
    return reserveAll([
      { limiter: limiters.perTeacherDay, key: caller.id },
      { limiter: limiters.globalDay, key: GLOBAL_BUDGET_KEY },
    ])
  }

  const guestHour = { limiter: limiters.perGuestHour, key: caller.ip }
  if (persistentDay) return reserveAll([guestHour])
  return reserveAll([
    guestHour,
    { limiter: limiters.guestGlobalDay, key: GUEST_GLOBAL_BUDGET_KEY },
    { limiter: limiters.globalDay, key: GLOBAL_BUDGET_KEY },
  ])
}

export function makeAssistantRouter(deps: AssistantRouterDeps): Hono {
  const router = new Hono()
  const slots = makeAssistantSlots(deps.slotLimits)

  router.post('/ask', deps.optionalAuth, async (c) => {
    const teacherId = c.get('optionalTeacherId')
    if (teacherId === undefined && deps.guestAiEnabled === false) {
      throw new AppError(FORBIDDEN_STATUS, 'Guest AI assistance is disabled')
    }
    const caller: Caller =
      teacherId !== undefined ? { kind: 'teacher', id: teacherId } : { kind: 'guest', ip: deps.clientIp(c) }

    const minuteDecision =
      caller.kind === 'teacher'
        ? deps.limiters.perTeacherMinute.hit(caller.id)
        : deps.limiters.perGuestMinute.hit(caller.ip)
    if (!minuteDecision.allowed) {
      throw new RateLimitedError(minuteDecision.retryAfterSeconds)
    }

    // Тело — до слота: иначе недосланный запрос держал бы общий слот до таймаута сервера
    const input = await readJsonBody(c, assistantAskInputSchema)
    const callerKey = caller.kind === 'teacher' ? `teacher:${caller.id}` : `guest:${caller.ip}`
    const releaseSlot = slots.tryAcquire(callerKey)
    if (releaseSlot === null) {
      throw new ServiceBusyError(deps.busyRetryAfterSeconds)
    }

    try {
      const result = await withAiBudget({
        reserveBudget: deps.reserveBudget,
        teacherId,
        releaseLocal: reserveLocalQuotas(deps.limiters, caller, deps.reserveBudget !== undefined),
        signal: c.req.raw.signal,
        shouldRefund: shouldRefundQuota,
      }, (signal) => deps.askAssistant(input, signal))
      return c.json(result, OK_STATUS)
    } finally {
      releaseSlot()
    }
  })

  return router
}
