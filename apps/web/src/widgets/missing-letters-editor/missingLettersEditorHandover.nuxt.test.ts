import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { missingLettersApi, type MissingLettersResponse } from '@/entities/missing-letters'
import { useAuthStore } from '@/features/auth'
import MissingLettersEditor from './MissingLettersEditor.vue'
import { useMissingLettersEditorStore } from './store'

type Guard = (to: { path: string }) => boolean | Promise<boolean>

const { navigateToMock, guards } = vi.hoisted(() => ({ navigateToMock: vi.fn(), guards: [] as unknown[] }))
mockNuxtImport('navigateTo', () => navigateToMock)
mockNuxtImport('onBeforeRouteLeave', () => (guard: unknown) => guards.push(guard))

const NOW = '2027-01-02T10:00:00.000Z'

it('слова от ИИ, пришедшие во время первого сохранения, не вызывают вопрос об уходе', async () => {
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
  const gaps = () => [{ start: 1, end: 2, distractors: [] }]
  const item = (word: string) => ({ word, hint: '', imageId: null, gaps: gaps() })
  let respond = (): void => undefined
  vi.spyOn(missingLettersApi, 'create').mockImplementation(
    (input) => new Promise((resolve) => {
      respond = () => resolve({
        ...input,
        id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
        shareToken: 'abcdefghijklmnopqrstuv',
        joinCode: '1234',
        createdAt: NOW,
        updatedAt: NOW,
      } as MissingLettersResponse)
    }),
  )
  const wrapper = await mountSuspended(MissingLettersEditor)
  const store = useMissingLettersEditorStore()
  Object.assign(store.activity, {
    title: 'Слова',
    group: 'other',
    content: { format: 'words', answerMode: 'keyboard', items: [item('молоко'), item('ворона')] },
  })
  const answers: (boolean | Promise<boolean>)[] = []
  navigateToMock.mockImplementation(async (path: string) => {
    answers.push((guards[0] as Guard)({ path }))
  })
  await flushPromises()

  await wrapper.get('form').trigger('submit')
  await flushPromises()
  store.applyInlineGenerated({ title: '', content: { format: 'words', answerMode: 'keyboard', items: [item('корова')] } })
  respond()
  await flushPromises()

  expect(store.isDirty).toBe(true)
  expect(answers).toEqual([true])
  wrapper.unmount()
})
