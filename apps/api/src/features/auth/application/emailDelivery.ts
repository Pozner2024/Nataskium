import { ExternalServiceError } from '../../../shared/errors'
import type { AuthMailJob, AuthMailOutbox, Clock, EmailSender } from '../types'

const TIMEOUT_STATUS = 408
const CONFLICT_STATUS = 409
const RATE_LIMITED_STATUS = 429
const SERVER_ERROR_STATUS = 500

function isRetryable(error: unknown): boolean {
  if (!(error instanceof ExternalServiceError)) return false
  const { status } = error
  return status === null || status === TIMEOUT_STATUS || status === CONFLICT_STATUS ||
    status === RATE_LIMITED_STATUS || status >= SERVER_ERROR_STATUS
}

export type EmailDelivery = Pick<AuthMailOutbox, 'prepare'>

const MAX_BATCH_PER_KIND = 4
const LEASE_MS = 60_000
const DURABLE_RETRY_MS = [5000, 30_000, 120_000, 600_000] as const

export function makeDurableEmailDelivery(outbox: AuthMailOutbox, sender: EmailSender, now: Clock = () => new Date()) {
  let running: Promise<void> | undefined

  async function deliver(job: AuthMailJob) {
    const started = now()
    const mail = await outbox.claim(job, started, new Date(started.getTime() + LEASE_MS))
    if (!mail) return
    if (job.deliveryAttempts > DURABLE_RETRY_MS.length || mail.expiresAt <= now()) {
      await outbox.finish(job, null)
      console.error('Email delivery expired or exhausted', { operation: job.operation })
      return
    }
    try {
      if (job.operation === 'register.verification') {
        await sender.sendVerificationEmail(mail.to, mail.rawToken, mail.locale)
      } else {
        await sender.sendPasswordResetEmail(mail.to, mail.rawToken, mail.displayName, mail.locale)
      }
    } catch (error) {
      const delay = DURABLE_RETRY_MS[job.deliveryAttempts]
      const retryAt = delay !== undefined && isRetryable(error) ? new Date(now().getTime() + delay) : null
      const next = retryAt && retryAt < mail.expiresAt ? retryAt : null
      await outbox.finish(job, next)
      console.error('Email delivery failed', {
        operation: job.operation,
        attempts: job.deliveryAttempts + 1,
        status: error instanceof ExternalServiceError ? error.status : undefined,
        retry: next !== null,
      })
      return
    }
    await outbox.finish(job, null)
    console.info('Email delivered', { operation: job.operation, attempts: job.deliveryAttempts + 1 })
  }

  async function runBatch() {
    const jobs = await outbox.due(now(), MAX_BATCH_PER_KIND)
    // Ждём и остальные отправки, даже если одна потеряла связь с БД.
    const results = await Promise.allSettled(jobs.map(deliver))
    const failures = results.filter((result) => result.status === 'rejected').length
    if (failures) console.error('Email delivery storage failure', { failures })
  }

  return {
    prepare: outbox.prepare,
    async run() {
      if (running) return running
      running = runBatch()
      try {
        await running
      } finally {
        running = undefined
      }
    },
    async drain() {
      await running
    },
  }
}
