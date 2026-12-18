import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeDurableEmailDelivery } from '../src/features/auth'
import type { AuthMailJob, AuthMailOutbox } from '../src/features/auth/types'
import { ExternalServiceError } from '../src/shared/errors'
import { makeRecordingEmailSender } from './fakes/recordingEmailSender'

const NOW = new Date('2026-01-01T12:00:00Z')
const EXPIRES = new Date('2026-01-01T13:00:00Z')
const JOB: AuthMailJob = { operation: 'passwordReset.request', tokenHash: 'fake-hash', deliveryAttempts: 0 }

function fixture(attempts: number, status: number, expiresAt = EXPIRES) {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const email = makeRecordingEmailSender({ failWith: new ExternalServiceError('resend', status) })
  const job = { ...JOB, deliveryAttempts: attempts }
  const finish = vi.fn<AuthMailOutbox['finish']>().mockResolvedValue(undefined)
  const outbox: AuthMailOutbox = {
    prepare: vi.fn(),
    due: async () => [job],
    claim: async () => ({ to: 'qa@example.test', rawToken: 'fake-token', locale: 'ru', displayName: null, expiresAt }),
    finish,
  }
  const worker = makeDurableEmailDelivery(outbox, email.sender, () => NOW)
  return { worker, email, outbox, finish, job, log }
}

afterEach(() => vi.restoreAllMocks())

describe('ограничение повторной доставки', () => {
  it.each([
    { attempts: 0, status: 429, delay: 5000 },
    { attempts: 1, status: 503, delay: 30_000 },
    { attempts: 4, status: 503, delay: null },
    { attempts: 0, status: 401, delay: null },
  ])('после $attempts попыток при $status: задержка $delay мс', async ({ attempts, status, delay }) => {
    const { worker, email, finish, job, log } = fixture(attempts, status)
    await worker.run()
    expect(email.sent).toHaveLength(1)
    expect(finish).toHaveBeenCalledExactlyOnceWith(job, delay ? new Date(NOW.getTime() + delay) : null)
    expect(log).toHaveBeenCalledExactlyOnceWith('Email delivery failed', {
      operation: JOB.operation, attempts: attempts + 1, status, retry: delay !== null,
    })
  })

  it('не отправляет письмо после окончания срока или исчерпания попыток при аварии', async () => {
    for (const [attempts, expiry] of [[0, NOW], [5, EXPIRES]] as const) {
      const { worker, email, finish, job } = fixture(attempts, 503, expiry)
      await worker.run()
      expect(email.sent).toHaveLength(0)
      expect(finish).toHaveBeenCalledExactlyOnceWith(job, null)
    }
  })

  it('не планирует повтор за пределами срока действия ссылки', async () => {
    const { worker, finish, job } = fixture(0, 503, new Date(NOW.getTime() + 1000))
    await worker.run()
    expect(finish).toHaveBeenCalledExactlyOnceWith(job, null)
  })

  it('два запуска не дублируют отправку; остановка дожидается подтверждения', async () => {
    const { worker, email, finish } = fixture(0, 503)
    const pending = Promise.withResolvers<void>()
    finish.mockReturnValue(pending.promise)
    const first = worker.run()
    const second = worker.run()
    const drained = vi.fn()
    const drain = worker.drain().then(drained)
    await vi.waitFor(() => expect(finish).toHaveBeenCalledTimes(1))
    expect(drained).not.toHaveBeenCalled()
    pending.resolve()
    await Promise.all([first, second, drain])
    expect(drained).toHaveBeenCalledTimes(1)
    expect(email.sent).toHaveLength(1)
  })
})
