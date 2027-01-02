import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { fillBlanksApi, type FillBlanksResponse } from '@/entities/fill-blanks'
import { useAuthStore } from '@/features/auth'
import { AppConfirmDialog } from '@/shared'
import FillBlanksEditor from './FillBlanksEditor.vue'
import { useFillBlanksEditorStore } from './store'

type Guard = (to: { path: string }) => boolean | Promise<boolean>

const { navigateToMock, guards } = vi.hoisted(() => ({ navigateToMock: vi.fn(), guards: [] as unknown[] }))
mockNuxtImport('navigateTo', () => navigateToMock)
mockNuxtImport('onBeforeRouteLeave', () => (guard: unknown) => guards.push(guard))

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const NOW = '2027-01-02T10:00:00.000Z'

beforeEach(() => {
  vi.restoreAllMocks()
  navigateToMock.mockReset()
  guards.length = 0
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
})

it('на время сохранения поля заблокированы, а текст от ИИ не вызывает вопрос об уходе при переходе к созданному заданию', async () => {
  let respond = (): void => undefined
  vi.spyOn(fillBlanksApi, 'create').mockImplementation(
    (input) =>
      new Promise<FillBlanksResponse>((resolve) => {
        respond = () => resolve({ ...input, id: ID, shareToken: 'abcdefghijklmnopqrstuv', joinCode: '1234', createdAt: NOW, updatedAt: NOW })
      }),
  )
  const wrapper = await mountSuspended(FillBlanksEditor)
  const store = useFillBlanksEditorStore()
  Object.assign(store.fillBlanks, { title: 'Реки', group: 'geography', text: 'Столица — [Париж], река — [Сена].' })
  await flushPromises()
  let canLeave: boolean | Promise<boolean> | undefined
  navigateToMock.mockImplementation(async (path: string) => {
    canLeave = (guards[0] as Guard)({ path })
  })

  await wrapper.get('form').trigger('submit')
  await flushPromises()

  for (const selector of ['#fill-blanks-title', '#fill-blanks-text', '.fill-blanks-editor__blank-chip']) {
    for (const field of wrapper.findAll(selector)) expect(field.attributes('disabled'), selector).toBeDefined()
  }

  store.applyInlineGenerated({ title: '', segments: ['Море — ', ', гора — ', '.'], blanks: ['Чёрное', 'Эльбрус'] })
  respond()
  await flushPromises()

  expect(store.isDirty).toBe(true)
  expect(canLeave).toBe(true)
  expect(wrapper.getComponent(AppConfirmDialog).props('open')).toBe(false)
  expect(wrapper.get('#fill-blanks-text').attributes('disabled')).toBeUndefined()
  wrapper.unmount()
})
