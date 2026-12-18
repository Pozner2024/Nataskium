import { AppError } from '../errors'

export const AI_TIMEOUT_STATUS = 504
export const AI_CANCELLED_STATUS = 408

export function createAiOperation(timeoutMs: number, requestSignal?: AbortSignal) {
  const startedAt = performance.now()
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal

  return {
    signal,
    ensureActive() {
      if (requestSignal?.aborted) throw new AppError(AI_CANCELLED_STATUS, 'AI request cancelled')
      if (signal.aborted || performance.now() - startedAt >= timeoutMs) {
        throw new AppError(AI_TIMEOUT_STATUS, 'AI request timed out')
      }
    },
  }
}
