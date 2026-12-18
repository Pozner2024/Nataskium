import type { AssistantAskInput, AssistantAskResponse } from '@nataskium/shared/schemas'
import type { Context, MiddlewareHandler } from 'hono'
import type { ReserveAiBudget } from '../../shared/application/aiBudget'
import type { RateLimiter } from '../../shared/middleware'

export type AskAssistantUseCase = (input: AssistantAskInput, signal?: AbortSignal) => Promise<AssistantAskResponse>

export type AssistantSlotLimits = {
  total: number
  perCaller: number
}

export type AssistantLimiters = {
  perGuestMinute: RateLimiter
  perGuestHour: RateLimiter
  guestGlobalDay: RateLimiter
  perTeacherMinute: RateLimiter
  perTeacherDay: RateLimiter
  globalDay: RateLimiter
}

export type AssistantRouterDeps = {
  reserveBudget?: ReserveAiBudget
  askAssistant: AskAssistantUseCase
  guestAiEnabled?: boolean
  optionalAuth: MiddlewareHandler
  clientIp: (c: Context) => string
  limiters: AssistantLimiters
  slotLimits: AssistantSlotLimits
  busyRetryAfterSeconds: number
}
