import { setTimeout as wait } from 'node:timers/promises'
import { ExternalServiceError } from '../../../shared/errors'
import type { AuthMailJob, AuthMailOutbox, Clock, EmailSender } from '../types'

const RETRY_DELAYS_MS = [500, 1500] as const
const TIMEOUT_STATUS = 408
const CONFLICT_STATUS = 409
const RATE_LIMITED_STATUS = 429
const SERVER_ERROR_STATUS = 500

type Delivery = {
  operation: 'register.verification' | 'passwordReset.request'
  tokenHash: string
  isCurrent: () => Promise<boolean>
  send: () => Promise<void>
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof ExternalServiceError)) return false
  const { status } = error
  return status === null || status === TIMEOUT_STATUS || status === CONFLICT_STATUS ||
    status === RATE_LIMITED_STATUS || status >= SERVER_ERROR_STATUS
}

export function makeEmailDelivery() {
  const pending = new Map<string, Promise<void>>()

  async function deliver(task: Delivery): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        if (!await task.isCurrent()) return
        await task.send()
        return
      } catch (error) {
        const delay = RETRY_DELAYS_MS[attempt]
        if (delay === undefined || !isRetryable(error)) {
          console.error('Email delivery failed', {
            operation: task.operation,
            attempts: attempt + 1,
            status: error instanceof ExternalServiceError ? error.status : undefined,
          })
          return
        }

        await wait(delay)
      }
    }
  }

  async function run(key: string, task: Delivery): Promise<void> {
    try {
      await deliver(task)
    } finally {
      pending.delete(key)
    }
  }

  return {
    enqueue(task: Delivery): void {
      const key = `${task.operation}:${task.tokenHash}`
      if (pending.has(key)) return
      pending.set(key, run(key, task))
    },

    async drain(): Promise<void> {
      await Promise.all(pending.values())
    },
  }
}

export type EmailDelivery = ReturnType<typeof makeEmailDelivery> | Pick<AuthMailOutbox, 'prepare'>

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
