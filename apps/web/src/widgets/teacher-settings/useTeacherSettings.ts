import { changePasswordSchema, deleteAccountSchema, googleReauthStartSchema, updateProfileSchema } from '@nataskium/shared/schemas'
import { computed, nextTick, ref, watch } from 'vue'
import { useLocalePath, useRouter } from '#imports'
import { authApi, authorizedRequest, logout as signOut, useAuthForm, useAuthStore, useSessionSync } from '@/features/auth'
import type { ChangePasswordPayload } from '@/features/change-password'
import { ApiError, AUTH_PATHS, NETWORK_ERROR_STATUS, useCurrentLocale } from '@/shared'

const GOOGLE_ACCOUNTS_ORIGIN = 'https://accounts.google.com'

// Действия страницы настроек. Сессия заканчивается (выход, удаление) — уход из кабинета делает layout teacher.
// useSessionSync — только в обработчиках: он работает лишь в браузере
export function useTeacherSettings() {
  const locale = useCurrentLocale()
  const localePath = useLocalePath()
  const router = useRouter()
  const auth = useAuthStore()
  const logoutFailed = ref(false)

  async function logout(): Promise<void> {
    if (auth.isLoggingOut) return
    logoutFailed.value = false
    logoutFailed.value = !(await signOut())
  }

  const isProfileLoading = ref(false)
  const isProfileSaved = ref(false)
  const profileError = ref('')

  async function updateProfile(rawName: string): Promise<boolean> {
    if (isProfileLoading.value) return false
    const parsed = updateProfileSchema.safeParse({ displayName: rawName.trim() })
    if (!parsed.success) {
      profileError.value = 'invalid'
      return false
    }
    isProfileLoading.value = true
    isProfileSaved.value = false
    profileError.value = ''
    try {
      const updated = await authorizedRequest((accessToken) => authApi.updateProfile(parsed.data, accessToken))
      auth.setTeacher(updated)
      isProfileSaved.value = true
      return true
    } catch {
      profileError.value = 'failed'
      return false
    } finally {
      isProfileLoading.value = false
    }
  }

  const passwordForm = useAuthForm('changePassword')
  const isPasswordChanged = ref(false)

  async function changePassword(payload: ChangePasswordPayload): Promise<void> {
    isPasswordChanged.value = false
    // locale — язык письма «пароль изменён»
    await passwordForm.submit(changePasswordSchema, payload, { ...payload, locale: locale.value }, async (input) => {
      const session = await authorizedRequest((accessToken) => authApi.changePassword(input, accessToken))
      // Сервер удалил остальные сессии и выдал новую: вкладки этого браузера получают её
      useSessionSync().publishSession(session, 'refresh')
      isPasswordChanged.value = true
    })
  }

  const deleteForm = useAuthForm('deleteAccount')
  const isDeleteOpen = ref(false)
  const deleteError = computed(() => deleteForm.formError.value ?? deleteForm.fieldErrors.value.password)

  async function deleteAccount(password: string): Promise<void> {
    const values = { password }
    // locale — язык письма «Аккаунт удалён»
    await deleteForm.submit(deleteAccountSchema, values, { ...values, locale: locale.value }, async (input) => {
      await authorizedRequest((accessToken) => authApi.deleteAccount(input, accessToken))
      isDeleteOpen.value = false
      // Сервер уже удалил аккаунт, сессии и refresh-cookie: очищаем сессию здесь и в других вкладках
      useSessionSync().publishLogout()
      // Layout кабинета при конце сессии уходит на главную: наш переход начинается после него и заменяет его
      await nextTick()
      await router.replace(localePath({ path: AUTH_PATHS.accountDeleted, query: { status: 'deleted' } }))
    })
  }

  // Аккаунт без пароля: «Вы уверены?» уже позади (диалог). Дальше вход в Google — и API сразу удаляет аккаунт,
  // итог показывает страница /auth/account-deleted. locale — язык этой страницы и письма об удалении
  async function deleteAccountWithGoogle(): Promise<void> {
    const payload = { locale: locale.value }
    await deleteForm.submit(googleReauthStartSchema, {}, payload, async (input) => {
      const url = await authorizedRequest((accessToken) => authApi.googleReauthStart(input, accessToken))
      // Адрес пришёл от нашего API, но уходить разрешено только на Google: никакой ответ не уведёт на чужой сайт
      if (new URL(url).origin !== GOOGLE_ACCOUNTS_ORIGIN) throw new ApiError(NETWORK_ERROR_STATUS)
      window.location.assign(url)
    })
  }

  // Повторное открытие диалога — без ошибки прошлой попытки
  watch(isDeleteOpen, (isOpen) => {
    if (!isOpen) deleteForm.clearErrors()
  })

  return {
    isProfileLoading,
    isProfileSaved,
    profileError,
    updateProfile,
    isPasswordLoading: passwordForm.isLoading,
    passwordError: passwordForm.formError,
    passwordFieldErrors: passwordForm.fieldErrors,
    isPasswordChanged,
    changePassword,
    isDeleteOpen,
    isDeleteLoading: deleteForm.isLoading,
    deleteError,
    deleteAccount,
    deleteAccountWithGoogle,
    logoutFailed,
    logout,
  }
}
