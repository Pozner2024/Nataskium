import type { AuthSessionResponse, TeacherView } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous'

// Access-токен — только в памяти: не в localStorage, sessionStorage и cookie. После перезагрузки страницы
// сессия восстанавливается через refresh (httpOnly cookie)
export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null)
  const teacher = ref<TeacherView | null>(null)
  const status = ref<SessionStatus>('unknown')
  // Растёт при каждой смене сессии, в том числе из другой вкладки: ждущий refresh видит, что токен уже обновили
  const sessionVersion = ref(0)
  // Отделяет запросы и кеш одного входа от другого, даже при повторном входе того же учителя.
  const loginVersion = ref(0)
  const isLoggingOut = ref(false)

  const isAuthenticated = computed(() => status.value === 'authenticated')

  function setSession(session: AuthSessionResponse, source: 'login' | 'refresh' = 'login'): void {
    const newLogin = source === 'login' || (status.value !== 'unknown' && teacher.value?.id !== session.teacher.id)
    accessToken.value = session.accessToken
    teacher.value = session.teacher
    status.value = 'authenticated'
    sessionVersion.value++
    if (newLogin) loginVersion.value++
  }

  function setTeacher(next: TeacherView): void {
    if (teacher.value?.id === next.id) teacher.value = next
  }

  function clearSession(): void {
    accessToken.value = null
    teacher.value = null
    status.value = 'anonymous'
    sessionVersion.value++
    loginVersion.value++
  }

  return { accessToken, teacher, status, sessionVersion, loginVersion, isAuthenticated, isLoggingOut, setSession, setTeacher, clearSession }
})
