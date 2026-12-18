import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, onUnmounted } from 'vue'
import { useRouter } from '#imports'
import { authApi, useAuthStore } from '@/features/auth'
import TeacherLayout from '../../../app/layouts/teacher.vue'

const SESSION = {
  accessToken: 'access-1',
  teacher: {
    id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
    email: 'qa-anna@example.test',
    displayName: 'Анна',
    hasPassword: true,
    hasGoogle: false,
  },
}

beforeEach(async () => {
  useAuthStore().$patch({ accessToken: null, teacher: null, status: 'unknown' })
  useAuthStore().setSession(SESSION)
  await useRouter().push('/teacher')
  await nextTick()
})

afterEach(() => {
  useAuthStore().$patch({ accessToken: null, teacher: null, status: 'unknown' })
})

describe('layout кабинета: конец сессии уводит на главную', () => {
  it('подтверждённый выход из редактора убирает черновик до перехода на главную', async () => {
    const signedOut = vi.spyOn(authApi, 'logout').mockResolvedValue()
    const unmountDraft = vi.fn()
    const Draft = defineComponent({
      setup() {
        onUnmounted(unmountDraft)
        return () => h('textarea', { value: 'Содержимое черновика' })
      },
    })
    const wrapper = await mountSuspended(TeacherLayout, {
      route: '/teacher/quiz/new',
      slots: { default: Draft },
    })
    const router = useRouter()
    const draftAlreadyHidden = vi.fn()
    const stop = router.beforeEach((to) => {
      if (to.path === '/') draftAlreadyHidden(!wrapper.find('textarea').exists())
    })

    try {
      await wrapper.get('.app-header__bar-logout').trigger('click')
      expect(wrapper.find('textarea').exists()).toBe(true)
      expect(signedOut).not.toHaveBeenCalled()

      await wrapper.get('.app-confirm-dialog__confirm').trigger('click')

      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
      expect(signedOut).toHaveBeenCalledOnce()
      expect(draftAlreadyHidden).toHaveBeenCalledWith(true)
      expect(unmountDraft).toHaveBeenCalledOnce()
    } finally {
      stop()
      wrapper.unmount()
      signedOut.mockRestore()
    }
  })

  it('при смене владельца скрывает кабинет, даже если статус остался authenticated', async () => {
    const wrapper = await mountSuspended(TeacherLayout, { route: '/teacher' })
    expect(wrapper.find('.teacher-layout').exists()).toBe(true)

    useAuthStore().setSession({ ...SESSION, teacher: { ...SESSION.teacher, id: 'other' } })
    await nextTick()

    expect(wrapper.find('.teacher-layout').exists()).toBe(false)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.fullPath).toBe('/'))
    wrapper.unmount()
  })

  it('выход (сессия очищена) на странице кабинета — переход на главную', async () => {
    const wrapper = await mountSuspended(TeacherLayout, { route: '/teacher' })

    useAuthStore().clearSession()

    // Переход на главную идёт через роутер асинхронно: ждём, пока он завершится
    await vi.waitFor(() => expect(useRouter().currentRoute.value.fullPath).toBe('/'))
    wrapper.unmount()
  })

  it('пока сессия есть, кабинет остаётся открытым', async () => {
    const wrapper = await mountSuspended(TeacherLayout, { route: '/teacher' })

    await nextTick()

    expect(useRouter().currentRoute.value.fullPath).toBe('/teacher')
    wrapper.unmount()
  })
})
