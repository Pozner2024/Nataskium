import { ApiError, NETWORK_ERROR_STATUS } from '@/shared'
import { useAuthStore } from './store'
import { useSessionSync } from './useSessionSync'

const UNAUTHORIZED_STATUS = 401

// Запрос от имени вошедшего учителя. Access-токен живёт 15 минут: на 401 — один refresh и один повтор.
// Сессии нет (refresh отказал) — store очищен, наружу уходит ApiError 401. Только в браузере
export async function authorizedRequest<T>(request: (accessToken: string) => Promise<T>): Promise<T> {
  const store = useAuthStore()
  const sessionSync = useSessionSync()
  const loginVersion = store.loginVersion

  function checkLogin(): void {
    if (loginVersion !== store.loginVersion) throw new ApiError(UNAUTHORIZED_STATUS)
  }

  function currentToken(): string {
    checkLogin()
    if (store.accessToken === null) throw new ApiError(UNAUTHORIZED_STATUS)
    return store.accessToken
  }

  // Токена в памяти нет — одна попытка восстановить сессию. Не вышло — сессии нет: повторный refresh ниже
  // ничего бы не дал и только тратил лимит /auth/refresh
  if (store.status === 'unknown' && store.accessToken === null) await sessionSync.refreshSession()
  const token = currentToken()

  let result: T
  try {
    result = await request(token)
  } catch (error) {
    checkLogin()
    if (!(error instanceof ApiError) || error.status !== UNAUTHORIZED_STATUS) throw error
    const activeToken = currentToken()
    if (activeToken === token) await sessionSync.refreshSession()
    result = await request(currentToken())
  }

  // Пока ждали ответ (включая повтор), другая вкладка могла завершить этот вход.
  checkLogin()
  // Сессия закончилась, черновик ждёт входа: данные не отдаём, но запрос сервер выполнил. Для сохранения это
  // потерянный ответ, а не отказ: после входа редактор сверит задание с сервером
  if (store.accessToken === null) throw new ApiError(NETWORK_ERROR_STATUS)
  return result
}
