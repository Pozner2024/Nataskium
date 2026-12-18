import { DEFAULT_LOCALE } from '@nataskium/shared/locales'
import type { RegisterInput } from '@nataskium/shared/schemas'
import type {
  Clock,
  EmailQuota,
  EmailSender,
  PasswordHasher,
  PendingRegistrationRepository,
  TeacherRepository,
  TokenService,
} from '../types'
import type { EmailDelivery } from './emailDelivery'
import { sendInBackground } from './sendInBackground'

const MS_PER_HOUR = 60 * 60 * 1000
const PENDING_REGISTRATION_TTL_HOURS = 24
export const PENDING_REGISTRATION_TTL_MS = PENDING_REGISTRATION_TTL_HOURS * MS_PER_HOUR

export type RegisterDeps = {
  teachers: TeacherRepository
  pendingRegistrations: PendingRegistrationRepository
  hasher: PasswordHasher
  tokens: TokenService
  emailSender: EmailSender
  emailDelivery?: EmailDelivery
  registrationEmailQuota: EmailQuota
  now: Clock
}

// Ответ один на все ветки (маршрут отдаёт 202): по нему не понять, есть ли аккаунт с этим email.
// Учитель создаётся только при подтверждении (verifyEmail) — до этого пароль лежит в записи регистрации
export function makeRegister(deps: RegisterDeps) {
  return async function register(input: RegisterInput): Promise<void> {
    // Язык письма — тот, на котором учитель видит сайт; без поля — язык по умолчанию
    const locale = input.locale ?? DEFAULT_LOCALE
    // Первым шагом во всех ветках: иначе ~10 мс argon2 выдали бы по времени, есть ли адрес
    const passwordHash = await deps.hasher.hash(input.password)

    // Сверх бюджета — ни письма, ни записи: число ожидающих регистраций на адрес ограничено бюджетом писем
    if (!deps.registrationEmailQuota.tryConsume(input.email)) return

    const existing = await deps.teachers.findByEmail(input.email)
    if (existing !== null) {
      sendInBackground('register.accountExists', () => deps.emailSender.sendAccountExistsEmail(input.email, existing.displayName, locale))
      return
    }

    // Новый адрес отвечает на INSERT дольше (единицы мс), чем существующий. Это допустимо: каждый замер тратит
    // бюджет писем этого адреса, а замер «есть ли аккаунт» на чужом адресе к тому же шлёт письмо его владельцу.
    // Сырой токен — только в письмо, в базе — его HMAC
    const now = deps.now()
    const registration = {
      email: input.email,
      passwordHash,
      displayName: input.displayName ?? null,
      expiresAt: new Date(now.getTime() + PENDING_REGISTRATION_TTL_MS),
    }
    if (deps.emailDelivery && 'prepare' in deps.emailDelivery) {
      const ticket = deps.emailDelivery.prepare('register.verification', locale, now)
      await deps.pendingRegistrations.create({ ...registration, ...ticket })
      return
    }

    const rawToken = deps.tokens.generateOpaqueToken()
    const tokenHash = deps.tokens.hashOpaqueToken(rawToken)
    await deps.pendingRegistrations.create({ ...registration, tokenHash })
    const send = () => deps.emailSender.sendVerificationEmail(input.email, rawToken, locale)
    if (!deps.emailDelivery) {
      sendInBackground('register.verification', send)
      return
    }

    deps.emailDelivery.enqueue({
      operation: 'register.verification',
      tokenHash,
      send,
      async isCurrent() {
        const record = await deps.pendingRegistrations.findByTokenHash(tokenHash)
        return record !== null && record.expiresAt > deps.now()
      },
    })
  }
}
