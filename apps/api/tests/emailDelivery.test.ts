import { describe, expect, it, vi } from 'vitest'
import { makeEmailDelivery } from '../src/features/auth'
import { ExternalServiceError } from '../src/shared/errors'

const OPERATION = 'passwordReset.request'

describe('фоновая доставка письма', () => {
  it('объединяет повторные задания одного токена и ждёт временную ошибку до успешной отправки', async () => {
    const queue = makeEmailDelivery()
    const send = vi.fn()
      .mockRejectedValueOnce(new ExternalServiceError('resend', 503))
      .mockResolvedValueOnce(undefined)
    const isCurrent = vi.fn().mockResolvedValue(true)
    const task = { operation: OPERATION, tokenHash: 'first-token-hash', isCurrent, send } as const

    queue.enqueue(task)
    queue.enqueue(task)
    await queue.drain()

    expect(send).toHaveBeenCalledTimes(2)
    expect(isCurrent).toHaveBeenCalledTimes(2)
  })

  it('пропускает токен, который перестал действовать после первой попытки', async () => {
    const queue = makeEmailDelivery()
    const send = vi.fn().mockRejectedValueOnce(new ExternalServiceError('resend', 429))
    const isCurrent = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)

    queue.enqueue({ operation: OPERATION, tokenHash: 'stale-token-hash', isCurrent, send })
    await queue.drain()

    expect(send).toHaveBeenCalledTimes(1)
    expect(isCurrent).toHaveBeenCalledTimes(2)
  })

  it('не повторяет постоянную ошибку и не пишет секреты или адрес получателя в лог', async () => {
    const queue = makeEmailDelivery()
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const send = vi.fn().mockRejectedValue(new ExternalServiceError('resend', 401))
      queue.enqueue({ operation: OPERATION, tokenHash: 'secret-token-hash', isCurrent: async () => true, send })
      await queue.drain()

      expect(send).toHaveBeenCalledTimes(1)
      expect(log).toHaveBeenCalledExactlyOnceWith('Email delivery failed', {
        operation: OPERATION,
        attempts: 1,
        status: 401,
      })
    } finally {
      log.mockRestore()
    }
  })
})
