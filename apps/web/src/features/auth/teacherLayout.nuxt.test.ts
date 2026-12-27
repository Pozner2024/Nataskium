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

describe('layout кабинета: шторка «Разделы»', () => {
  it('открывается модально с фокусом внутри, Esc закрывает, фокус возвращается на кнопку', async () => {
    const wrapper = await mountSuspended(TeacherLayout, { route: '/teacher', attachTo: document.body })
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
    try {
      const opener = wrapper.get<HTMLButtonElement>('.teacher-tabs [aria-haspopup="dialog"]')
      opener.element.focus()
      await opener.trigger('click')

      const drawer = wrapper.get<HTMLDialogElement>('dialog.teacher-layout__drawer')
      expect(showModal).toHaveBeenCalledOnce()
      expect(drawer.element.open).toBe(true)
      expect(drawer.find('nav').exists()).toBe(true)

      await drawer.trigger('cancel')
      await nextTick()

      expect(drawer.element.open).toBe(false)
      expect(drawer.find('nav').exists()).toBe(false)
      expect(document.activeElement).toBe(opener.element)
    } finally {
      showModal.mockRestore()
      wrapper.unmount()
    }
  })
})

it('layout кабинета: шторка закрывается, когда экран стал шире и меню видно сбоку', async () => {
  const listeners: ((event: { matches: boolean }) => void)[] = []
  const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => listeners.push(listener),
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => true,
  }) as unknown as MediaQueryList)
  const wrapper = await mountSuspended(TeacherLayout, { route: '/teacher', attachTo: document.body })
  try {
    await wrapper.get('.teacher-tabs [aria-haspopup="dialog"]').trigger('click')
    const drawer = wrapper.get<HTMLDialogElement>('dialog.teacher-layout__drawer')
    expect(drawer.element.open).toBe(true)

    for (const listener of listeners) listener({ matches: true })
    await nextTick()

    expect(drawer.element.open).toBe(false)
  } finally {
    wrapper.unmount()
    matchMedia.mockRestore()
  }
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
