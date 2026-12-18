import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fillBlanksApi } from '@/entities/fill-blanks'
import { useAuthStore } from '@/features/auth'
import FillBlanksEditorPage from './FillBlanksEditorPage.vue'

const { useSeoMetaMock } = vi.hoisted(() => ({ useSeoMetaMock: vi.fn() }))
mockNuxtImport('useSeoMeta', () => useSeoMetaMock)

const mounted: { unmount: () => void }[] = []

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.restoreAllMocks()
  useSeoMetaMock.mockReset()
})

describe('FillBlanksEditorPage', () => {
  it('новое задание: заголовок, редактор и noindex/nofollow', async () => {
    const wrapper = await mountSuspended(FillBlanksEditorPage)
    mounted.push(wrapper)
    await flushPromises()

    const seo = useSeoMetaMock.mock.calls[0]![0] as { title: () => string; robots: string }
    expect(wrapper.get('h1').text()).toBe('Новое заполнение пропусков')
    expect(wrapper.find('.fill-blanks-editor').exists()).toBe(true)
    expect(seo.title()).toBe('Новое заполнение пропусков')
    expect(seo.robots).toBe('noindex, nofollow')
  })

  it('редактирование: заголовок редактирования и загрузка по id', async () => {
    useAuthStore().setSession({
      accessToken: 'access-1',
      teacher: { id: 't1', email: 'a@example.test', displayName: 'A', hasPassword: true, hasGoogle: false },
    })
    const get = vi.spyOn(fillBlanksApi, 'get').mockResolvedValue({
      id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
      shareToken: 'abcdefghijklmnopqrstuv',
      joinCode: '1234',
      title: 'Столицы',
      showAnswers: true,
      gradingScale: null,
      customGradingScale: null,
      group: 'geography',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      segments: ['Столица — ', ', река — ', '.'],
      blanks: ['Париж', 'Сена'],
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
    })

    const wrapper = await mountSuspended(FillBlanksEditorPage, {
      props: { fillBlanksId: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b' },
    })
    mounted.push(wrapper)
    await flushPromises()

    const seo = useSeoMetaMock.mock.calls[0]![0] as { title: () => string }
    expect(wrapper.get('h1').text()).toBe('Редактирование заполнения пропусков')
    expect(seo.title()).toBe('Редактирование заполнения пропусков')
    expect(get).toHaveBeenCalledWith('6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b', 'access-1')
  })
})
