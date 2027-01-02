import { type AuthSessionResponse, authSessionResponseSchema } from '@nataskium/shared/schemas'
import { ApiError } from '@/shared'
import { authApi } from './authApi'
import type { SessionEnd, SessionStatus } from './store'

const CHANNEL_NAME = 'nataskium-auth'
const REFRESH_LOCK_NAME = 'nataskium-refresh'
const UNAUTHORIZED_STATUS = 401

type SyncMessage = { type: 'session' | 'refresh'; session: AuthSessionResponse } | { type: SessionEnd }

// Часть store, нужная синхронизации: так модуль проверяется с фейковым store
export type SessionStore = {
  readonly accessToken: string | null
  readonly sessionVersion: number
  readonly status: SessionStatus
  readonly teacher: { id: string } | null
  // Открыт черновик, который ждёт входа своего учителя
  readonly isSessionEnded?: boolean
  setSession(session: AuthSessionResponse, source?: 'login' | 'refresh'): void
  clearSession(reason?: SessionEnd): void
}

// Без Web Locks (Safari < 15.4) операции с refresh-cookie идут по очереди внутри вкладки
export type SessionSyncEnvironment = {
  locks?: Pick<LockManager, 'request'>
  createChannel?: (name: string) => Pick<BroadcastChannel, 'postMessage' | 'addEventListener' | 'close'>
  refresh?: () => Promise<AuthSessionResponse>
}

function parseMessage(data: unknown): SyncMessage | null {
  if (typeof data !== 'object' || data === null || !('type' in data)) return null
  if (data.type === 'logout' || data.type === 'expired') return { type: data.type }
  if ((data.type !== 'session' && data.type !== 'refresh') || !('session' in data)) return null
  // Сообщения same-origin, но формат всё равно проверяем: в store попадает только корректная сессия
  const session = authSessionResponseSchema.safeParse(data.session)
  return session.success ? { type: data.type, session: session.data } : null
}

function defaultEnvironment(): SessionSyncEnvironment {
  return {
    locks: typeof navigator !== 'undefined' && 'locks' in navigator ? navigator.locks : undefined,
    createChannel: typeof BroadcastChannel === 'undefined' ? undefined : (name) => new BroadcastChannel(name),
    refresh: authApi.refresh,
  }
}

// Refresh-токен ротируется при каждом refresh: две вкладки, отправившие один и тот же токен одновременно,
// сработали бы как повторное использование, и сервер удалил бы сессию. Поэтому refresh — по одному:
// между вкладками через Web Locks, внутри вкладки — через общий промис. Безопасность держит блокировка:
// следующая вкладка отправляет уже новую cookie, которую браузер сохранил из ответа предыдущей.
// Рассылка сессии — только экономия запроса: если сообщение пришло раньше блокировки, refresh не нужен
export function createSessionSync(store: SessionStore, environment: SessionSyncEnvironment = defaultEnvironment()) {
  const refresh = environment.refresh ?? authApi.refresh
  const channel = environment.createChannel?.(CHANNEL_NAME) ?? null
  let inFlight: Promise<boolean> | null = null
  let localSessionLock: Promise<void> | null = null

  channel?.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = parseMessage(event.data)
    if (message?.type === 'session') store.setSession(message.session)
    if (message?.type === 'refresh' && (store.status !== 'anonymous' || store.isSessionEnded)) {
      if (store.teacher && store.teacher.id !== message.session.teacher.id) return
      store.setSession(message.session, 'refresh')
    }
    if (message?.type === 'logout' || message?.type === 'expired') store.clearSession(message.type)
  })

  async function refreshOnce(versionBefore: number, type: 'session' | 'refresh'): Promise<boolean> {
    // Пока ждали блокировку, другая вкладка уже обновила сессию и прислала её
    if (store.sessionVersion !== versionBefore) return store.accessToken !== null

    try {
      const session = await refresh()
      if (store.sessionVersion !== versionBefore) return store.accessToken !== null
      publishSession(session, type)
      return true
    } catch (error) {
      if (store.sessionVersion !== versionBefore) return store.accessToken !== null
      // Повторять со старым токеном нельзя (решение пользователя): 401 — сессии нет, нужен вход
      if (error instanceof ApiError && error.status === UNAUTHORIZED_STATUS) {
        store.clearSession('expired')
        return false
      }
      throw error
    }
  }

  // Выход тоже меняет refresh-cookie. Его ответ не должен пересекаться с её ротацией.
  async function withSessionLock(operation: () => Promise<boolean>): Promise<boolean> {
    if (environment.locks) return environment.locks.request(REFRESH_LOCK_NAME, operation)

    const previous = localSessionLock
    let release!: () => void
    const current = new Promise<void>((resolve) => { release = resolve })
    localSessionLock = current
    if (previous !== null) await previous

    try {
      return await operation()
    } finally {
      if (localSessionLock === current) localSessionLock = null
      release()
    }
  }

  // Google возвращает cookie нового входа, хотя access-токен получаем через тот же refresh.
  function refreshSession(type: 'session' | 'refresh' = 'refresh'): Promise<boolean> {
    if (inFlight !== null) return inFlight

    const versionBefore = store.sessionVersion
    const run = withSessionLock(() => refreshOnce(versionBefore, type))
    inFlight = run.finally(() => {
      inFlight = null
    })
    return inFlight
  }

  // После входа, подтверждения email и привязки Google: другие вкладки получают ту же сессию
  function publishSession(session: AuthSessionResponse, type: 'session' | 'refresh' = 'session'): void {
    store.setSession(session, type === 'refresh' ? 'refresh' : 'login')
    channel?.postMessage({ type, session } satisfies SyncMessage)
  }

  function publishLogout(): void {
    store.clearSession()
    channel?.postMessage({ type: 'logout' } satisfies SyncMessage)
  }

  // Сервер завершил все сессии учителя без явного выхода: черновики в других вкладках ждут его входа
  function publishSessionEnd(): void {
    store.clearSession('expired')
    channel?.postMessage({ type: 'expired' } satisfies SyncMessage)
  }

  return { refreshSession, publishSession, publishLogout, publishSessionEnd, withSessionLock, close: () => channel?.close() }
}

export type SessionSync = ReturnType<typeof createSessionSync>
