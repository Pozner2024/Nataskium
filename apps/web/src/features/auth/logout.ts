import { authApi } from './authApi'
import { useAuthStore } from './store'
import { useSessionSync } from './useSessionSync'

// true — сервер подтвердил выход, сессия очищена и в других вкладках. false — не подтвердил: сессия остаётся
// видимой, чтобы учитель не ушёл с общего компьютера, считая, что вышел
export async function logout(): Promise<boolean> {
  const store = useAuthStore()
  if (store.isLoggingOut) return false
  const loginVersion = store.loginVersion
  const sync = useSessionSync()
  store.isLoggingOut = true
  try {
    return await sync.withSessionLock(async () => {
      if (loginVersion !== store.loginVersion) return !store.isAuthenticated
      await authApi.logout()
      if (loginVersion !== store.loginVersion) return !store.isAuthenticated
      sync.publishLogout()
      return true
    })
  } catch {
    return false
  } finally {
    store.isLoggingOut = false
  }
}
