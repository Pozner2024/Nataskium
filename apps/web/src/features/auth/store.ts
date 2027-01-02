import type { AuthSessionResponse, TeacherView } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous'
export type SessionEnd = 'logout' | 'expired'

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

  // Сессия закончилась не по воле учителя, а в редакторе несохранённый черновик: он ждёт входа того же учителя.
  // id наружу не отдаём и нигде не сохраняем: он нужен только для сравнения
  const draftOwnerId = ref<string | null>(null)
  const isSessionEnded = computed(() => draftOwnerId.value !== null)
  const openDrafts = new Set<() => boolean>()

  function hasUnsavedDraft(): boolean {
    return [...openDrafts].some((isUnsaved) => isUnsaved())
  }

  function isDraftOwner(teacherId: string): boolean {
    if (draftOwnerId.value !== null) return draftOwnerId.value === teacherId
    return !isLoggingOut.value && teacher.value?.id === teacherId && hasUnsavedDraft()
  }

  function addDraft(isUnsaved: () => boolean): void {
    openDrafts.add(isUnsaved)
  }

  function removeDraft(isUnsaved: () => boolean): void {
    openDrafts.delete(isUnsaved)
    // Редактор закрыли, не войдя снова: хранить прошлый вход больше незачем
    if (isSessionEnded.value && openDrafts.size === 0) clearSession()
  }

  function setSession(session: AuthSessionResponse, source: 'login' | 'refresh' = 'login'): void {
    const isOtherTeacher = status.value !== 'unknown' && teacher.value?.id !== session.teacher.id
    const newLogin = !isDraftOwner(session.teacher.id) && (source === 'login' || isOtherTeacher)
    draftOwnerId.value = null
    accessToken.value = session.accessToken
    teacher.value = session.teacher
    status.value = 'authenticated'
    sessionVersion.value++
    if (newLogin) loginVersion.value++
  }

  function setTeacher(next: TeacherView): void {
    if (teacher.value?.id === next.id) teacher.value = next
  }

  function clearSession(reason: SessionEnd = 'logout'): void {
    const keepsDraft = reason === 'expired' && (isSessionEnded.value || hasUnsavedDraft())
    draftOwnerId.value = keepsDraft ? (draftOwnerId.value ?? teacher.value?.id ?? null) : null
    accessToken.value = null
    teacher.value = null
    status.value = 'anonymous'
    sessionVersion.value++
    if (!isSessionEnded.value) loginVersion.value++
  }

  return {
    accessToken,
    teacher,
    status,
    sessionVersion,
    loginVersion,
    isAuthenticated,
    isSessionEnded,
    isLoggingOut,
    setSession,
    setTeacher,
    clearSession,
    addDraft,
    removeDraft,
  }
})
