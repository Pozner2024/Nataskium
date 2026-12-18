import { isLocale, type Locale } from '@nataskium/shared/locales'
import type { PrismaClient } from '../../../generated/prisma/client'
import type { AuthMailJob, AuthMailOperation, AuthMailOutbox, TokenService } from '../types'

const DUE_SELECT = { tokenHash: true, deliveryAttempts: true }
const MAIL_SELECT = { deliveryLocale: true, deliveryNonce: true, expiresAt: true }
const CLEAR_TICKET = { deliveryAt: null, deliveryNonce: null, deliveryLocale: null }

type MailRow = {
  deliveryLocale: string | null
  deliveryNonce: string | null
  expiresAt: Date
  email: string
  displayName: string | null
}

// В базе только одноразовый случайный nonce и HMAC ссылки. После доставки nonce стирается.
// Префикс отделяет получение ссылки от обычного хэширования токенов тем же ключом.
export function makeAuthMailOutbox(prisma: PrismaClient, tokens: Pick<TokenService, 'generateOpaqueToken' | 'hashOpaqueToken'>): AuthMailOutbox {
  function derive(operation: AuthMailOperation, nonce: string, locale: Locale): string {
    const mac = tokens.hashOpaqueToken(`auth-mail:v1:${operation}:${locale}:${nonce}`)
    return Buffer.from(mac, 'hex').toString('base64url')
  }

  async function finish(job: AuthMailJob, retryAt: Date | null) {
    // Новая ссылка может заменить старую, пока письмо ещё в пути.
    const where = { tokenHash: job.tokenHash, deliveryAttempts: job.deliveryAttempts + 1 }
    const data = retryAt ? { deliveryAt: retryAt } : CLEAR_TICKET
    if (job.operation === 'register.verification') await prisma.pendingRegistration.updateMany({ where, data })
    else await prisma.passwordReset.updateMany({ where, data })
  }

  async function readClaim(job: AuthMailJob, now: Date, leaseUntil: Date): Promise<MailRow | null> {
    const where = {
      tokenHash: job.tokenHash,
      deliveryAttempts: job.deliveryAttempts + 1,
      deliveryAt: leaseUntil,
      expiresAt: { gt: now },
    }
    if (job.operation === 'register.verification') {
      const row = await prisma.pendingRegistration.findUnique({ where, select: { ...MAIL_SELECT, email: true } })
      return row && { ...row, displayName: null }
    }
    const row = await prisma.passwordReset.findUnique({
      where,
      select: { ...MAIL_SELECT, teacher: { select: { email: true, displayName: true } } },
    })
    return row && { ...row, ...row.teacher }
  }

  return {
    prepare(operation, locale, now) {
      const deliveryNonce = tokens.generateOpaqueToken()
      const tokenHash = tokens.hashOpaqueToken(derive(operation, deliveryNonce, locale))
      return { tokenHash, deliveryNonce, deliveryLocale: locale, deliveryAt: now }
    },

    async due(now, takePerKind) {
      const query = {
        where: { deliveryAt: { lte: now }, expiresAt: { gt: now } },
        orderBy: { deliveryAt: 'asc' as const },
        take: takePerKind,
        select: DUE_SELECT,
      }
      const [registrations, resets] = await Promise.all([
        prisma.pendingRegistration.findMany(query),
        prisma.passwordReset.findMany(query),
      ])
      return [
        ...registrations.map((row) => ({ ...row, operation: 'register.verification' as const })),
        ...resets.map((row) => ({ ...row, operation: 'passwordReset.request' as const })),
      ]
    },

    async claim(job, now, leaseUntil) {
      // CAS без транзакции вокруг сети: при аварии следующая попытка доступна после leaseUntil.
      const where = {
        tokenHash: job.tokenHash,
        deliveryAt: { lte: now },
        deliveryAttempts: job.deliveryAttempts,
        expiresAt: { gt: now },
      }
      const data = { deliveryAt: leaseUntil, deliveryAttempts: { increment: 1 } }
      const result = job.operation === 'register.verification'
        ? await prisma.pendingRegistration.updateMany({ where, data })
        : await prisma.passwordReset.updateMany({ where, data })
      if (result.count !== 1) return null

      const row = await readClaim(job, now, leaseUntil)
      if (!row) return null
      const { deliveryNonce, deliveryLocale } = row
      if (deliveryNonce && isLocale(deliveryLocale)) {
        const rawToken = derive(job.operation, deliveryNonce, deliveryLocale)
        if (tokens.hashOpaqueToken(rawToken) === job.tokenHash) {
          return { rawToken, to: row.email, displayName: row.displayName, locale: deliveryLocale, expiresAt: row.expiresAt }
        }
      }
      await finish(job, null)
      console.error('Email delivery ticket invalid', { operation: job.operation })
      return null
    },

    finish,
  }
}
