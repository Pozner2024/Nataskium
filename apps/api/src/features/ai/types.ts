import type { AiGenerateInput, AiGenerateResponse } from '@nataskium/shared/schemas'
import type { MiddlewareHandler } from 'hono'
import type { ReserveAiBudget } from '../../shared/application/aiBudget'
import type { RateLimiter } from '../../shared/middleware'

export type AiGenerateUseCase = (input: AiGenerateInput, signal?: AbortSignal) => Promise<AiGenerateResponse>

export type AiSlotLimits = {
  total: number
  perTeacher: number
}

export type AiLimiters = {
  perTeacherMinute: RateLimiter
  perTeacherDay: RateLimiter
  globalDay: RateLimiter
}

export type AiRouterDeps = {
  reserveBudget?: ReserveAiBudget
  generateActivity: AiGenerateUseCase
  requireAuth: MiddlewareHandler
  limiters: AiLimiters
  slotLimits: AiSlotLimits
  busyRetryAfterSeconds: number
}
