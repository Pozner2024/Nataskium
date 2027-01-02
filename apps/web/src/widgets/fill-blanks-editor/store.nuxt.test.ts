import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillBlanksApi, type FillBlanksInput, type FillBlanksResponse } from '@/entities/fill-blanks'
import { useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import { useFillBlanksEditorStore } from './store'

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const NOW = '2026-11-28T10:00:00.000Z'

let store: ReturnType<typeof useFillBlanksEditorStore>

function fillValid(): void {
  store.fillBlanks.title = 'Столицы и реки'
  store.fillBlanks.group = 'geography'
  store.fillBlanks.text = 'Столица Франции — [Париж], а река — [Сена].'
}

function respond(input: FillBlanksInput): FillBlanksResponse {
  return {
    ...input,
    id: ID,
    shareToken: SHARE_TOKEN,
    joinCode: '1234',
    createdAt: NOW,
    updatedAt: NOW,
  }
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

describe('useFillBlanksEditorStore: начальное состояние и разметка', () => {
  it('старт — пустой текст, 0 пропусков, isDirty = false', () => {
    expect(store.fillBlanks.text).toBe('')
    expect(store.blanksCount).toBe(0)
    expect(store.segments).toEqual([''])
    expect(store.isDirty).toBe(false)
  })

  it('unmarkBlank убирает скобки вокруг слова и очищает ошибки текста', async () => {
    fillValid()
    store.fillBlanks.text = 'Столица [Париж] и [париж].'
    await store.save()
    expect(store.errorOf('blanks.1')).toBeDefined()

    store.unmarkBlank(1)

    expect(store.fillBlanks.text).toBe('Столица [Париж] и париж.')
    expect(store.blanksCount).toBe(1)
    expect(store.errorOf('blanks.1')).toBeUndefined()
  })
})

describe('useFillBlanksEditorStore: проверка перед сохранением', () => {
  it('меньше 2 пропусков — ошибка blanks, запрос не отправляется', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    fillValid()
    store.fillBlanks.text = 'Только один [пропуск] в тексте.'

    expect(await store.save()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(store.saveStatus).toBe('invalid')
    expect(store.errorOf('blanks')?.message).toContain('At least 2')
  })

  it('синтаксическая ошибка скобок — ошибка text, запрос не отправляется', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    fillValid()
    store.fillBlanks.text = 'Один [первый] и [второй и [третий'

    expect(await store.save()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(store.saveStatus).toBe('invalid')
    expect(store.errorOf('text')).toBeDefined()
  })

  it('некорректный раздел — ошибка у group до запроса', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    fillValid()
    store.fillBlanks.group = 'INVALID!'

    expect(await store.save()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(store.errorOf('group')?.message).toBe('Invalid group')
  })

  it('раздел не выбран — подставляется «Разное» (other)', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => respond(input))
    fillValid()
    store.fillBlanks.group = ''

    expect(await store.save()).toBe(true)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ group: 'other' }), 'access-1')
  })

  it('дубликат слова по fillBlankKey (регистр, пробелы, NFC/NFD) отмечается у обоих пропусков', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    fillValid()
    store.fillBlanks.text = 'Слово [\u0065\u0301clair] и [\u00e9CLAIR].'

    expect(await store.save()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(store.duplicateBlankIndexes).toEqual(new Set([0, 1]))
    expect(store.errorOf('blanks.0')).toEqual({ message: 'Duplicate text', partner: 2 })
    expect(store.errorOf('blanks.1')).toEqual({ message: 'Duplicate text', partner: 1 })
  })

  it('текст только из пропусков без связных слов — ошибка segments', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    fillValid()
    store.fillBlanks.text = '[первый]   [второй]'

    expect(await store.save()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(store.errorOf('segments')?.message).toBe('Text must contain at least one non-empty segment')
  })
})

describe('useFillBlanksEditorStore: сохранение и загрузка', () => {
  it('create → update с плоским FillBlanksResponse и канонизацией текста', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => respond(input))
    const update = vi.spyOn(fillBlanksApi, 'update').mockImplementation(async (_id, input) => respond(input))
    fillValid()
    store.fillBlanks.title = '  Столицы и реки  '
    store.fillBlanks.text = 'Столица Франции — [ Париж ], а река — [ Сена ].'

    expect(await store.save()).toBe(true)
    expect(create).toHaveBeenCalledOnce()
    expect(create.mock.calls[0]?.[0].title).toBe('Столицы и реки')
    expect(create.mock.calls[0]?.[0].blanks).toEqual(['Париж', 'Сена'])
    expect(store.id).toBe(ID)
    expect(store.shareToken).toBe(SHARE_TOKEN)
    expect(store.saveStatus).toBe('saved')
    expect(store.isDirty).toBe(false)
    expect(store.fillBlanks.text).toBe('Столица Франции — [Париж], а река — [Сена].')

    store.fillBlanks.title = 'Новое название'
    expect(store.isDirty).toBe(true)
    expect(await store.save()).toBe(true)
    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ title: 'Новое название' }), 'access-1', NOW)
  })

  it('409 → limitReached, 400 с issues → invalid, сеть → failed', async () => {
    fillValid()
    vi.spyOn(fillBlanksApi, 'create').mockRejectedValueOnce(new ApiError(409))
    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('limitReached')

    vi.spyOn(fillBlanksApi, 'create').mockRejectedValueOnce(
      new ApiError(400, [{ path: ['blanks', '1'], message: 'Duplicate text' }]),
    )
    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('invalid')
    expect(store.errorOf('blanks.1')?.message).toBe('Duplicate text')

    vi.spyOn(fillBlanksApi, 'create').mockRejectedValueOnce(new TypeError('network'))
    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('failed')
  })

  it('load плоского ответа заполняет текст с пропусками без isDirty', async () => {
    const response: FillBlanksResponse = {
      id: ID,
      shareToken: SHARE_TOKEN,
      joinCode: '1234',
      title: 'Столицы',
      showAnswers: true,
      gradingScale: 'five',
      customGradingScale: null,
      group: 'geography',
      timer: { mode: 'stopwatch' },
      introTheme: 'nataskium-day',
      segments: ['Столица — ', ', река — ', '.'],
      blanks: ['Париж', 'Сена'],
      createdAt: NOW,
      updatedAt: NOW,
    }
    vi.spyOn(fillBlanksApi, 'get').mockResolvedValue(response)

    await store.load(ID)

    expect(store.loadStatus).toBe('ready')
    expect(store.fillBlanks.text).toBe('Столица — [Париж], река — [Сена].')
    expect(store.fillBlanks.gradingScale).toBe('five')
    expect(store.isDirty).toBe(false)
  })

  it('load 404 → notFound, ответ после reset игнорируется', async () => {
    vi.spyOn(fillBlanksApi, 'get').mockRejectedValueOnce(new ApiError(404))
    await store.load(ID)
    expect(store.loadStatus).toBe('notFound')

    let resolveGet!: (value: FillBlanksResponse) => void
    vi.spyOn(fillBlanksApi, 'get').mockReturnValueOnce(new Promise((resolve) => (resolveGet = resolve)))
    const loading = store.load(ID)
    store.reset()
    resolveGet(respond({
      title: 'T',
      showAnswers: true,
      gradingScale: null,
      customGradingScale: null,
      group: 'geography',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      segments: ['A ', ' ', ''],
      blanks: ['x', 'y'],
    }))
    await loading
    expect(store.id).toBeNull()
    expect(store.fillBlanks.text).toBe('')
  })
})

describe('useFillBlanksEditorStore: правки во время сохранения', () => {
  function pendingCreate(): { respondNow: () => void } {
    let respondNow = (): void => undefined
    vi.spyOn(fillBlanksApi, 'create').mockImplementation(
      (input) => new Promise((resolve) => (respondNow = () => resolve(respond(input)))),
    )
    return { respondNow: () => respondNow() }
  }

  it('текст и название, изменённые во время save, остаются после ответа, isDirty = true', async () => {
    const request = pendingCreate()
    fillValid()
    const pending = store.save()

    store.fillBlanks.title = 'Новое название'
    store.fillBlanks.text += ' А город — [Лион].'
    request.respondNow()
    expect(await pending).toBe(true)

    expect(store.id).toBe(ID)
    expect(store.fillBlanks.title).toBe('Новое название')
    expect(store.fillBlanks.text).toBe('Столица Франции — [Париж], а река — [Сена]. А город — [Лион].')
    expect(store.isDirty).toBe(true)
  })

  it('ответ ИИ, пришедший во время save, не теряется, а нетронутое название приводится к серверному', async () => {
    const request = pendingCreate()
    fillValid()
    store.fillBlanks.title = ' Столицы и реки '
    const pending = store.save()

    store.applyInlineGenerated({ title: 'От ИИ', segments: ['Море — ', ', гора — ', '.'], blanks: ['Чёрное', 'Эльбрус'] })
    request.respondNow()
    await pending

    expect(store.fillBlanks.title).toBe('Столицы и реки')
    expect(store.fillBlanks.text).toBe('Море — [Чёрное], гора — [Эльбрус].')
    expect(store.isDirty).toBe(true)
  })
})
