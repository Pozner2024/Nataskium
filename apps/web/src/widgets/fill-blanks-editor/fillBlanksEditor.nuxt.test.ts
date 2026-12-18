import { MAX_FILL_BLANKS } from '@nataskium/shared/schemas'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearNuxtState } from '#imports'
import { fillBlanksApi, type FillBlanksInput, type FillBlanksResponse } from '@/entities/fill-blanks'
import { libraryApi } from '@/entities/library'
import { useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import FillBlanksEditor from './FillBlanksEditor.vue'
import { useFillBlanksEditorStore } from './store'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const TEACHER = { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false }
const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const NOW = '2026-11-28T10:00:00.000Z'

const mounted: { unmount: () => void }[] = []

function fillTitleAndGroup(): void {
  const store = useFillBlanksEditorStore()
  store.fillBlanks.title = 'Столицы и реки'
  store.fillBlanks.group = 'geography'
}

function saved(input: FillBlanksInput): FillBlanksResponse {
  return { ...input, id: ID, shareToken: SHARE_TOKEN, joinCode: '1234', createdAt: NOW, updatedAt: NOW }
}

async function mountEditor(fillBlanksId?: string, attachTo?: HTMLElement) {
  const wrapper = await mountSuspended(FillBlanksEditor, { props: { fillBlanksId }, attachTo })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function submit(wrapper: VueWrapper): Promise<void> {
  await wrapper.find('.fill-blanks-editor__form').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  clearNuxtState('library-groups')
  vi.restoreAllMocks()
  navigateToMock.mockReset()
  useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

describe('Редактор «Заполнение пропусков»: разметка, предпросмотр и банк слов', () => {
  it('кнопка «Сделать пропуском» оборачивает выделение, обновляет предпросмотр и банк слов (N / 20)', async () => {
    const wrapper = await mountEditor(undefined, document.body)
    const store = useFillBlanksEditorStore()
    store.fillBlanks.text = 'Столица Франции — Париж.'
    await flushPromises()

    const textarea = wrapper.get<HTMLTextAreaElement>('#fill-blanks-text').element
    const markButton = wrapper.get('.fill-blanks-editor__mark-blank')
    expect(markButton.attributes('disabled')).toBeDefined()

    const start = store.fillBlanks.text.indexOf(' Париж')
    const end = start + ' Париж'.length
    textarea.setSelectionRange(start, end)
    await wrapper.get('#fill-blanks-text').trigger('select')
    await flushPromises()

    expect(markButton.attributes('disabled')).toBeUndefined()
    await markButton.trigger('click')
    await flushPromises()

    expect(store.fillBlanks.text).toBe('Столица Франции — [Париж].')
    expect(wrapper.findAll('.fill-blanks-editor__blank-chip')).toHaveLength(1)
    expect(wrapper.get('.fill-blanks-editor__blank-chip').text()).toContain('Париж')
    expect(wrapper.findAll('.fill-blanks-editor__bank-item').map((el) => el.text())).toEqual(['Париж'])
    expect(wrapper.get('.fill-blanks-editor__blanks-count').text()).toBe('1 из 20')
  })

  it('клик по чипу в предпросмотре снимает пропуск и возвращает слово в текст', async () => {
    const wrapper = await mountEditor()
    const store = useFillBlanksEditorStore()
    store.fillBlanks.text = 'Столица [Париж], река [Сена].'
    await flushPromises()

    expect(wrapper.findAll('.fill-blanks-editor__blank-chip')).toHaveLength(2)
    await wrapper.findAll('.fill-blanks-editor__blank-chip')[0]!.trigger('click')
    await flushPromises()

    expect(store.fillBlanks.text).toBe('Столица Париж, река [Сена].')
    expect(wrapper.findAll('.fill-blanks-editor__blank-chip')).toHaveLength(1)
    expect(wrapper.findAll('.fill-blanks-editor__bank-item').map((el) => el.text())).toEqual(['Сена'])
    expect(wrapper.find('#fill-blanks-min-blanks').exists()).toBe(true)
  })

  it('при 20 пропусках кнопка «Сделать пропуском» выключена и видна подсказка максимума', async () => {
    const wrapper = await mountEditor()
    const store = useFillBlanksEditorStore()
    store.fillBlanks.text = Array.from({ length: MAX_FILL_BLANKS }, (_, i) => `ч${i} [w${i}]`).join(' ') + ' лишнее'
    await flushPromises()

    const textarea = wrapper.get<HTMLTextAreaElement>('#fill-blanks-text').element
    const start = store.fillBlanks.text.indexOf('лишнее')
    textarea.setSelectionRange(start, start + 'лишнее'.length)
    await wrapper.get('#fill-blanks-text').trigger('select')
    await flushPromises()

    expect(wrapper.get('.fill-blanks-editor__mark-blank').attributes('disabled')).toBeDefined()
    expect(wrapper.find('#fill-blanks-max-blanks').exists()).toBe(true)
  })

  it('HTML в тексте и пропусках выводится текстом без v-html', async () => {
    const wrapper = await mountEditor()
    useFillBlanksEditorStore().fillBlanks.text = '<b>До</b> [<i>слово</i>] и [два].'
    await flushPromises()

    expect(wrapper.find('.fill-blanks-editor__preview b').exists()).toBe(false)
    expect(wrapper.find('.fill-blanks-editor__preview i').exists()).toBe(false)
    expect(wrapper.get('.fill-blanks-editor__preview').text()).toContain('<b>До</b>')
    expect(wrapper.findAll('.fill-blanks-editor__blank-chip')[0]!.text()).toContain('<i>слово</i>')
  })
})

describe('Редактор «Заполнение пропусков»: ошибки и фокус', () => {
  it('фокус переходит на первое невалидное поле по порядку: title → group → text', async () => {
    vi.spyOn(libraryApi, 'groups').mockResolvedValue({
      groups: [{ slug: 'geography', names: { ru: 'География', en: 'Geography', de: 'Geografie', fr: 'Géographie' } }],
    })
    const wrapper = await mountEditor(undefined, document.body)

    useFillBlanksEditorStore().fillBlanks.group = 'неверный раздел'
    await submit(wrapper)
    expect(document.activeElement?.id).toBe('fill-blanks-title')

    useFillBlanksEditorStore().fillBlanks.title = 'Столицы'
    await submit(wrapper)
    expect(document.activeElement?.id).toBe('quiz-group')

    useFillBlanksEditorStore().fillBlanks.group = 'geography'
    await submit(wrapper)
    expect(document.activeElement?.id).toBe('fill-blanks-text')
    expect(wrapper.get('#fill-blanks-text').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#fill-blanks-text-error').attributes('role')).toBe('alert')
  })

  it('дубликат подсвечивает оба чипа в предпросмотре и банке слов, и показывает номера пропусков', async () => {
    const wrapper = await mountEditor()
    fillTitleAndGroup()
    useFillBlanksEditorStore().fillBlanks.text = 'Раз [Париж] и [париж].'
    await flushPromises()

    await submit(wrapper)

    expect(wrapper.findAll('.fill-blanks-editor__blank-chip--invalid')).toHaveLength(2)
    expect(wrapper.findAll('.fill-blanks-editor__bank-item--invalid')).toHaveLength(2)
    expect(wrapper.get('#fill-blanks-text-error').text()).toContain('№1')
    expect(wrapper.get('#fill-blanks-text-error').text()).toContain('№2')
  })

  it('409 при создании — сообщение о лимите заданий', async () => {
    const wrapper = await mountEditor()
    fillTitleAndGroup()
    useFillBlanksEditorStore().fillBlanks.text = 'Столица [Париж] и река [Сена].'
    await flushPromises()
    vi.spyOn(fillBlanksApi, 'create').mockRejectedValue(new ApiError(409))

    await submit(wrapper)

    expect(wrapper.get('.fill-blanks-editor__error-text').text()).toContain('Достигнут лимит: не больше 100 заданий')
  })
})

describe('Редактор «Заполнение пропусков»: сохранение, загрузка и настройки', () => {
  it('создание → navigateTo на /teacher/fill-blanks/<id> с replace, без повторного get, видна плашка «Задание сохранено»', async () => {
    vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => saved(input))
    const get = vi.spyOn(fillBlanksApi, 'get')
    const wrapper = await mountEditor()
    fillTitleAndGroup()
    useFillBlanksEditorStore().fillBlanks.text = 'Столица [Париж] и река [Сена].'
    await flushPromises()

    await submit(wrapper)

    expect(wrapper.find('.fill-blanks-editor__saved').exists()).toBe(true)
    expect(wrapper.get('.fill-blanks-editor__saved-link').attributes('href')).toBe('/teacher')
    expect(navigateToMock).toHaveBeenCalledTimes(1)
    expect(navigateToMock.mock.calls[0]?.[0]).toMatch(new RegExp(`/teacher/fill-blanks/${ID}$`))
    expect(navigateToMock.mock.calls[0]?.[1]).toEqual({ replace: true })
    expect(get).not.toHaveBeenCalled()
  })

  it('404 при загрузке — «Задание не найдено»', async () => {
    vi.spyOn(fillBlanksApi, 'get').mockRejectedValue(new ApiError(404))

    const wrapper = await mountEditor(ID)

    expect(wrapper.get('[role="alert"]').text()).toBe('Задание не найдено')
  })

  it('размонтирование без создания сбрасывает store', async () => {
    const wrapper = await mountEditor()
    fillTitleAndGroup()
    await flushPromises()

    wrapper.unmount()
    mounted.splice(0)

    expect(useFillBlanksEditorStore().fillBlanks.title).toBe('')
    expect(useFillBlanksEditorStore().id).toBeNull()
  })

  it('встроенные настройки показывают подсказку fillblanks и сохраняются по «Сохранить»', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create').mockImplementation(async (input) => saved(input))
    const update = vi.spyOn(fillBlanksApi, 'update').mockImplementation(async (_id, input) => saved(input))
    const wrapper = await mountEditor()
    fillTitleAndGroup()
    useFillBlanksEditorStore().fillBlanks.text = 'Столица [Париж] и река [Сена].'
    await flushPromises()

    expect(wrapper.get('#quiz-show-answers-hint').text()).toContain('какие пропуски заполнены верно')

    await submit(wrapper)
    expect(create).toHaveBeenCalledTimes(1)
    const store = useFillBlanksEditorStore()
    expect(store.isDirty).toBe(false)

    const checkbox = wrapper.get<HTMLInputElement>('#quiz-show-answers')
    await checkbox.setValue(false)
    await flushPromises()

    expect(store.fillBlanks.showAnswers).toBe(false)
    expect(store.isDirty).toBe(true)
    expect(update).not.toHaveBeenCalled()

    await submit(wrapper)

    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ showAnswers: false }), 'access-1', NOW)
    expect(store.isDirty).toBe(false)
  })

  it('невалидные минуты блокируют «Сохранить» и переводят фокус на #quiz-time-limit', async () => {
    const create = vi.spyOn(fillBlanksApi, 'create')
    const wrapper = await mountEditor(undefined, document.body)
    fillTitleAndGroup()
    const store = useFillBlanksEditorStore()
    store.fillBlanks.text = 'Столица [Париж] и река [Сена].'
    store.fillBlanks.timer = { mode: 'limit', seconds: 600 }
    await flushPromises()

    const minutes = wrapper.get<HTMLInputElement>('#quiz-time-limit')
    minutes.element.value = '0'
    await minutes.trigger('input')
    await flushPromises()

    await submit(wrapper)
    expect(create).not.toHaveBeenCalled()
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(true)
    expect(document.activeElement?.id).toBe('quiz-time-limit')
  })
})
