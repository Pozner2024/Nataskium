import type { AuthSession, Clock, RefreshTokenRepository, TeacherAccount, TeacherView, TokenService } from '../types'
import { sessionInvalid } from './authErrors'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const REFRESH_TOKEN_TTL_DAYS = 14
const SESSION_ABSOLUTE_TTL_DAYS = 30
// Решение пользователя: refresh скользящий на 14 дней, но сессия живёт не дольше 30 дней с входа
export const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY
export const SESSION_ABSOLUTE_TTL_MS = SESSION_ABSOLUTE_TTL_DAYS * MS_PER_DAY
export const MAX_ACTIVE_SESSIONS = 5

export type IssueSessionDeps = {
  refreshTokens: RefreshTokenRepository
  tokens: TokenService
  now: Clock
}

// Скользящий срок refresh, но не дальше абсолютного срока сессии (CHECK refresh_tokens_expires_within_family_check)
export function refreshTokenExpiry(now: Date, familyExpiresAt: Date): Date {
  return new Date(Math.min(now.getTime() + REFRESH_TOKEN_TTL_MS, familyExpiresAt.getTime()))
}

export function toTeacherView(teacher: TeacherAccount): TeacherView {
  return {
    id: teacher.id,
    email: teacher.email,
    displayName: teacher.displayName,
    hasPassword: teacher.passwordHash !== null,
    hasGoogle: teacher.googleId !== null,
    ...(teacher.createdAt ? { createdAt: teacher.createdAt.toISOString() } : {}),
  }
}

// Вход, подтверждение email и вход через Google: новая семья refresh-токенов и access-токен.
// verifiedPasswordHash — хэш, с которым сверили пароль: если его успели сменить, сессия не выдаётся
// verifiedGoogleId — Google, через который вошли: если сброс пароля успел его отвязать, сессия тоже не выдаётся
export async function issueSession(
  deps: IssueSessionDeps,
  teacher: TeacherAccount,
  verifiedPasswordHash?: string,
  verifiedGoogleId?: string,
): Promise<AuthSession> {
  const now = deps.now()
  const familyExpiresAt = new Date(now.getTime() + SESSION_ABSOLUTE_TTL_MS)
  const refreshTokenExpiresAt = refreshTokenExpiry(now, familyExpiresAt)
  const refreshToken = deps.tokens.generateOpaqueToken()

  const created = await deps.refreshTokens.createFamily(
    {
      teacherId: teacher.id,
      familyId: crypto.randomUUID(),
      familyExpiresAt,
      tokenHash: deps.tokens.hashOpaqueToken(refreshToken),
      expiresAt: refreshTokenExpiresAt,
    },
    MAX_ACTIVE_SESSIONS,
    verifiedPasswordHash,
    ...(verifiedGoogleId === undefined ? [] : [verifiedGoogleId]),
  )
  // Учителя удалили или сменили пароль, пока шла проверка пароля или ссылки: сессии нет
  if (!created) throw sessionInvalid()

  return {
    accessToken: await deps.tokens.signAccessToken(teacher.id),
    refreshToken,
    refreshTokenExpiresAt,
    teacher: toTeacherView(teacher),
  }
}
