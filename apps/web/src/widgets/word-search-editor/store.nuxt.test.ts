import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { wordSearchApi, type WordSearchInput, type WordSearchResponse } from '@/entities/word-search'
import { useAuthStore } from '@/features/auth'
import { useWordSearchEditorStore } from './store'

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const NOW = '2027-01-02T10:00:00.000Z'

function saved(input: WordSearchInput): WordSearchResponse {
  return { ...input, id: ID, shareToken: 'abcdefghijklmnopqrstuv', joinCode: '1234', createdAt: NOW, updatedAt: NOW }
}

beforeEach(() => {
  vi.restoreAllMocks()
  setActivePinia(createPinia())
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'a@example.test', displayName: 'A', hasPassword: true, hasGoogle: false },
  })
})

it('слова от ИИ, пришедшие во время сохранения, остаются несохранёнными и уходят со следующим сохранением', async () => {
  const store = useWordSearchEditorStore()
  store.applyGeneratedDraft({ title: 'Животные', words: ['КОТ', 'ТОК', 'КИТ'] })
  let respond = (): void => undefined
  vi.spyOn(wordSearchApi, 'create').mockImplementation(
    (input) => new Promise((resolve) => (respond = () => resolve(saved(input)))),
  )
  const update = vi.spyOn(wordSearchApi, 'update').mockImplementation(async (_id, input) => saved(input))

  const pending = store.save()
  expect(store.applyInlineGenerated({ title: '', words: ['КИНО'] })).toEqual({ added: 1 })
  respond()
  expect(await pending).toBe(true)
  expect(store.isDirty).toBe(true)

  expect(await store.save()).toBe(true)
  expect(update.mock.calls[0]?.[1].content.words.map(({ word }) => word)).toContain('КИНО')
  expect(store.isDirty).toBe(false)
})
