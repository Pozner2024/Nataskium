import type { AiGenerateInput, AiGenerateResponse } from '@nataskium/shared/schemas'
import type { MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../shared/middleware'

export type AiGenerateUseCase = (input: AiGenerateInput) => Promise<AiGenerateResponse>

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
  generateActivity: AiGenerateUseCase
  requireAuth: MiddlewareHandler
  limiters: AiLimiters
  slotLimits: AiSlotLimits
  busyRetryAfterSeconds: number
}
