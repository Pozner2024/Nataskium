import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../src/app'
import {
  makeAuthMailOutbox,
  makeDurableEmailDelivery,
  makePasswordHasher,
  makeTokenService,
  PRODUCTION_LIMITS,
  type PasswordHasher,
} from '../../src/features/auth'
import type { PrismaClient } from '../../src/generated/prisma/client'
import { ExternalServiceError } from '../../src/shared/errors'
import { makeRecordingEmailSender } from '../fakes/recordingEmailSender'
import { TEST_ENV, TEST_WEB_ORIGIN, fromIp } from '../fakes/testApp'
import { createTeacher, hours, newTokenHash } from './authFixtures'
import { createTestPrisma, truncateAll } from './testDatabase'

const EMAIL = 'qa-outbox@example.test'
const PASSWORD = 'qa-correct-horse-1957'
const tokens = makeTokenService({ jwtSecret: TEST_ENV.JWT_SECRET, hmacSecret: TEST_ENV.HMAC_SECRET })
let prisma: PrismaClient
let hasher: PasswordHasher

function client() {
  const email = makeRecordingEmailSender()
  const outbox = makeAuthMailOutbox(prisma, tokens)
  const worker = makeDurableEmailDelivery(outbox, email.sender)
  const app = createApp({
    env: TEST_ENV, prisma, limits: PRODUCTION_LIMITS, passwordHasher: hasher,
    emailSender: email.sender, emailDelivery: worker, googleIdentity: null, imageStorage: null,
  })
  function post(path: string, input: unknown) {
    return app.request('/api/auth/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: TEST_WEB_ORIGIN },
      body: JSON.stringify(input),
    }, fromIp())
  }
  return { email, outbox, worker, post }
}

beforeAll(async () => {
  prisma = await createTestPrisma()
  hasher = await makePasswordHasher()
})

beforeEach(async () => {
  await truncateAll(prisma)
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
})

afterEach(() => vi.restoreAllMocks())

afterAll(async () => {
  await truncateAll(prisma)
  await prisma.$disconnect()
})

describe('доставка писем из PostgreSQL с тестовым отправителем', () => {
  it('после перезапуска отправляет регистрацию один раз, не хранит сырой токен и принимает ссылку', async () => {
    const first = client()
    const response = await first.post('register', { email: EMAIL, password: PASSWORD, locale: 'de' })
    expect(response.status).toBe(202)
    expect(first.email.sent).toHaveLength(0)
    const saved = await prisma.pendingRegistration.findFirstOrThrow()
    expect(saved.deliveryAt).toBeInstanceOf(Date)
    const restarted = client()
    const competing = client()
    await Promise.all([restarted.worker.run(), competing.worker.run()])
    const sent = [...restarted.email.sent, ...competing.email.sent]
    expect(sent).toHaveLength(1)
    const mail = sent[0]
    if (mail.kind !== 'verification') throw new Error('expected verification mail')
    expect(mail.locale).toBe('de')
    expect(saved.tokenHash).toBe(tokens.hashOpaqueToken(mail.rawToken))
    expect(JSON.stringify(saved)).not.toContain(mail.rawToken)
    expect(await prisma.pendingRegistration.findFirstOrThrow()).toMatchObject({
      deliveryNonce: null, deliveryAt: null, deliveryLocale: null, deliveryAttempts: 1,
    })
    expect((await restarted.post('verify-email', { token: mail.rawToken, password: PASSWORD })).status).toBe(200)
  })

  it('сброс сохраняет единый ответ и повторяет только актуальную ссылку после временного сбоя', async () => {
    await createTeacher(prisma, EMAIL)
    const first = client()
    const unavailable = await first.post('forgot-password', { email: 'absent@example.test' })
    const accepted = await first.post('forgot-password', { email: EMAIL, locale: 'en' })
    expect(unavailable.status).toBe(202)
    expect(accepted.status).toBe(202)
    expect(await accepted.json()).toEqual(await unavailable.json())
    const original = await prisma.passwordReset.findFirstOrThrow()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const rejected = makeRecordingEmailSender({ failWith: new ExternalServiceError('resend', 503) })
    await makeDurableEmailDelivery(first.outbox, rejected.sender).run()
    const retry = await prisma.passwordReset.findFirstOrThrow()
    expect(retry.deliveryAttempts).toBe(1)
    if (!retry.deliveryAt) throw new Error('missing retry time')
    const restarted = client()
    await makeDurableEmailDelivery(restarted.outbox, restarted.email.sender, () => retry.deliveryAt!).run()
    expect(restarted.email.sent).toEqual(rejected.sent)
    const mail = restarted.email.sent[0]
    if (mail.kind !== 'passwordReset') throw new Error('expected reset mail')
    expect(mail.locale).toBe('en')
    expect(JSON.stringify(original)).not.toContain(mail.rawToken)
    for (const secret of [EMAIL, original.tokenHash, mail.rawToken]) expect(JSON.stringify(error.mock.calls)).not.toContain(secret)
    expect((await restarted.post('reset-password', { token: mail.rawToken, password: PASSWORD })).status).toBe(204)
  })

  it('перехватывает незавершённое задание после аренды, не позволяет старому ответу затереть новую ссылку', async () => {
    await createTeacher(prisma, EMAIL)
    const { post, outbox, email } = client()
    await post('forgot-password', { email: EMAIL })
    const now = new Date()
    const [old] = await outbox.due(now, 1)
    const lease = new Date(now.getTime() + 60_000)
    const first = await outbox.claim(old, now, lease)
    expect(first).not.toBeNull()
    await makeDurableEmailDelivery(outbox, email.sender, () => now).run()
    expect(email.sent).toHaveLength(0)
    await makeDurableEmailDelivery(outbox, email.sender, () => lease).run()
    expect(email.sent).toMatchObject([{ kind: 'passwordReset', rawToken: first?.rawToken }])

    await post('forgot-password', { email: EMAIL })
    await outbox.finish(old, null)
    const replacement = await prisma.passwordReset.findFirstOrThrow()
    expect(replacement.tokenHash).not.toBe(old.tokenHash)
    expect(replacement.deliveryAttempts).toBe(0)
    expect(replacement.deliveryAt).toBeInstanceOf(Date)
    await makeDurableEmailDelivery(outbox, email.sender).run()
    expect(email.sent).toHaveLength(2)
  })

  it('пропускает старые записи без задания, заменённые, отозванные и истёкшие ссылки', async () => {
    const teacher = await createTeacher(prisma, EMAIL)
    const { worker, email, outbox, post } = client()
    const now = new Date()
    await prisma.passwordReset.create({
      data: { teacherId: teacher.id, tokenHash: newTokenHash(), expiresAt: new Date(now.getTime() + hours(1)) },
    })
    await worker.run()
    expect(email.sent).toHaveLength(0)
    await post('forgot-password', { email: EMAIL })
    const [old] = await outbox.due(new Date(), 1)
    await post('forgot-password', { email: EMAIL })
    expect(await outbox.claim(old, new Date(), new Date(Date.now() + 60_000))).toBeNull()
    const [current] = await outbox.due(new Date(), 1)
    await prisma.teacher.delete({ where: { id: teacher.id } })
    expect(await outbox.claim(current, new Date(), new Date(Date.now() + 60_000))).toBeNull()
    await post('register', { email: EMAIL, password: PASSWORD })
    await makeDurableEmailDelivery(outbox, email.sender, () => new Date(Date.now() + hours(25))).run()
    expect(email.sent).toHaveLength(0)
  })
})
