import {
  MAX_BLANK_WORD_LENGTH,
  MAX_FILL_BLANKS,
  MAX_FILL_BLANKS_TEXT_LENGTH,
} from '@nataskium/shared/schemas'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillBlanksApi, type FillBlanksInput, type FillBlanksResponse } from '@/entities/fill-blanks'
import { useAuthStore } from '@/features/auth'
import { useFillBlanksEditorStore } from './store'

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const NOW = '2026-11-28T10:00:00.000Z'

let store: ReturnType<typeof useFillBlanksEditorStore>

function respond(input: FillBlanksInput): FillBlanksResponse {
  return { ...input, id: ID, shareToken: SHARE_TOKEN, joinCode: '1234', createdAt: NOW, updatedAt: NOW }
}

function setupValid(text: string): void {
  store.fillBlanks.title = 'Тема'
  store.fillBlanks.group = 'geography'
  store.fillBlanks.text = text
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'a@example.test', displayName: 'A', hasPassword: true, hasGoogle: false },
  })
  store = useFillBlanksEditorStore()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useFillBlanksEditorStore: граничные значения', () => {
  it('слово пропуска ровно 60 символов сохраняется, 61 — ошибка без запроса', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => respond(input))
    const word60 = 'я'.repeat(MAX_BLANK_WORD_LENGTH)
    setupValid(`Слово [${word60}] и [два].`)

    expect(await store.save()).toBe(true)
    expect(create).toHaveBeenCalledOnce()

    const word61 = 'б'.repeat(MAX_BLANK_WORD_LENGTH + 1)
    store.fillBlanks.text = `Слово [${word61}] и [два].`
    expect(store.tooLongBlankIndexes).toEqual(new Set([0]))
    expect(await store.save()).toBe(false)
    expect(store.errorOf('blanks.0')?.message).toContain('at most 60')
    expect(create).toHaveBeenCalledOnce()
  })

  it('20 пропусков сохраняются, 21 — ошибка без запроса', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => respond(input))
    const text20 = Array.from({ length: MAX_FILL_BLANKS }, (_, i) => `Часть ${i} [w${i}]`).join(' ')
    setupValid(text20)

    expect(await store.save()).toBe(true)
    expect(create.mock.calls[0]?.[0].blanks).toHaveLength(MAX_FILL_BLANKS)

    setupValid(`${text20} [extra]`)
    expect(await store.save()).toBe(false)
    expect(store.errorOf('blanks')?.message).toContain('At most 20')
    expect(create).toHaveBeenCalledOnce()
  })

  it('суммарная длина сегментов 3000 сохраняется (скобки и слова не считаются), 3001 — ошибка', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => respond(input))
    const pad = 'а'.repeat(MAX_FILL_BLANKS_TEXT_LENGTH - 2)
    setupValid(`${pad}[один] [два]`)
    expect(store.segmentsLength).toBe(MAX_FILL_BLANKS_TEXT_LENGTH - 1)
    expect(await store.save()).toBe(true)

    setupValid(`${pad}бв[один] [два]`)
    expect(store.segmentsLength).toBe(MAX_FILL_BLANKS_TEXT_LENGTH + 1)
    expect(await store.save()).toBe(false)
    expect(store.errorOf('segments')?.message).toContain('at most 3000')
    expect(create).toHaveBeenCalledOnce()
  })

  it('перенос строки внутри пропуска и управляющие символы в сегменте блокируются', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    setupValid('Текст [слово\nперенос] и [два].')
    expect(await store.save()).toBe(false)
    expect(store.errorOf('text')).toBeDefined()

    setupValid('Текст\u0007 [один] и [два].')
    expect(await store.save()).toBe(false)
    expect(store.errorOf('segments.0')?.message).toBe('Text contains invalid characters')
    expect(create).not.toHaveBeenCalled()
  })

  it('возврат текста к сохранённому снимает isDirty', async () => {
    vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => respond(input))
    setupValid('Один [раз] и [два].')
    await store.save()

    store.fillBlanks.text = 'Изменено [раз] и [два].'
    expect(store.isDirty).toBe(true)
    store.fillBlanks.text = 'Один [раз] и [два].'
    expect(store.isDirty).toBe(false)
  })

  it('двойной вызов save отправляет один запрос, reset во время save игнорирует поздний ответ', async () => {
    setupValid('Один [раз] и [два].')
    let resolveCreate!: (value: FillBlanksResponse) => void
    const create = vi.spyOn(fillBlanksApi, 'create').mockReturnValue(new Promise((resolve) => (resolveCreate = resolve)))

    const first = store.save()
    const second = store.save()
    expect(await second).toBe(false)
    expect(create).toHaveBeenCalledTimes(1)

    store.reset()
    resolveCreate(respond({
      title: 'Тема',
      showAnswers: true,
      gradingScale: null,
      customGradingScale: null,
      group: 'geography',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      segments: ['Один ', ' и ', '.'],
      blanks: ['раз', 'два'],
    }))
    expect(await first).toBe(false)
    expect(store.id).toBeNull()
    expect(store.saveStatus).toBe('idle')
  })
})
