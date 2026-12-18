import { AppError } from '../errors'
import { AI_CANCELLED_STATUS } from './aiOperation'

export type ReserveAiBudget = (teacherId?: string) => Promise<() => Promise<void>>

type AiBudgetOptions = {
  reserveBudget?: ReserveAiBudget
  teacherId?: string
  releaseLocal?: () => void
  signal: AbortSignal
  shouldRefund: (error: unknown) => boolean
}

export async function withAiBudget<T>(
  { reserveBudget, teacherId, releaseLocal, signal, shouldRefund }: AiBudgetOptions,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  let refund: (() => Promise<void>) | undefined
  let started = false
  try {
    refund = await reserveBudget?.(teacherId)
    // Запрос могли отменить во время транзакции, до обращения к провайдеру.
    if (signal.aborted) throw new AppError(AI_CANCELLED_STATUS, 'AI request cancelled')
    started = true
    return await run(signal)
  } catch (error) {
    if (!started || shouldRefund(error)) {
      releaseLocal?.()
      try {
        await refund?.()
      } catch {
        // Исходный ответ сохраняем. Повторять неоднозначное списание в БД нельзя.
        console.error('AiBudgetRefundFailed')
      }
    }
    throw error
  }
}
