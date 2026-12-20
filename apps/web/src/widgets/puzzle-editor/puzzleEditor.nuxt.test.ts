import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newPuzzle, puzzleApi, type PuzzleResponse } from '@/entities/puzzle'
import { useAuthStore } from '@/features/auth'
import { ImageField } from '@/features/image-field'
import { ApiError } from '@/shared'
import PuzzleEditor from './PuzzleEditor.vue'
import { usePuzzleEditorStore } from './store'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const IMAGE = { id: '1b2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f', url: 'https://storage.example.test/map.webp' }
const SAVED: PuzzleResponse = {
  ...newPuzzle(),
  title: 'Карта',
  id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
  shareToken: 'abcdefghijklmnopqrstuv',
  joinCode: '1234',
  content: { imageId: IMAGE.id, size: 4 },
  imageUrl: IMAGE.url,
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T10:01:00.000Z',
}
const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  navigateToMock.mockReset()
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'teacher@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.restoreAllMocks()
})

async function mountEditor(puzzleId?: string) {
  const wrapper = await mountSuspended(PuzzleEditor, {
    props: { puzzleId },
    global: { stubs: { GroupSelect: true } },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

describe('Редактор пазлов', () => {
  it('требует название и картинку, после удаления картинки снова блокирует сохранение', async () => {
    const create = vi.spyOn(puzzleApi, 'create').mockResolvedValue(SAVED)
    const wrapper = await mountEditor()

    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('#puzzle-title').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#puzzle-image-error').exists()).toBe(true)

    await wrapper.get('#puzzle-title').setValue(SAVED.title)
    const field = wrapper.getComponent(ImageField)
    field.vm.$emit('change', IMAGE)
    await flushPromises()
    expect(wrapper.find('#puzzle-image-error').exists()).toBe(false)
    await wrapper.get('.image-field__remove').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('#puzzle-image-error').exists()).toBe(true)
    expect(wrapper.get('.image-field').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.get('.image-field').attributes('aria-describedby')).toBeUndefined()
    const pick = wrapper.get('.image-field__pick')
    expect(pick.attributes('aria-invalid')).toBeUndefined()
    expect(pick.attributes('aria-describedby')).toBe('puzzle-image-error')
    expect(pick.attributes('data-invalid')).toBe('true')
    expect(document.activeElement).toBe(pick.element)
    expect(wrapper.find('.puzzle-editor__preview').exists()).toBe(false)
    expect(create).not.toHaveBeenCalled()
  })

  it('меняет разрез в предпросмотре и сохраняет выбранную сетку без оценки', async () => {
    const create = vi.spyOn(puzzleApi, 'create').mockImplementation(async (input) => ({ ...SAVED, ...input }))
    const wrapper = await mountEditor()
    await wrapper.get('#puzzle-title').setValue(SAVED.title)
    expect(wrapper.find('#quiz-grading').exists()).toBe(false)
    expect(wrapper.find('#quiz-show-answers').exists()).toBe(false)
    const field = wrapper.getComponent(ImageField)
    expect(field.props('requireCrop')).toBe(true)
    field.vm.$emit('change', IMAGE)
    await flushPromises()

    const pieces = () => wrapper.findAll('.puzzle-editor__preview > path')
    expect(pieces()).toHaveLength(9)
    for (const size of [2, 4, 5]) {
      await wrapper.get(`input[name="puzzle-size"][value="${size}"]`).setValue()
      expect(pieces()).toHaveLength(size * size)
    }
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(create).toHaveBeenCalledWith({ ...newPuzzle(), title: SAVED.title, content: { ...SAVED.content, size: 5 } }, 'access-1')
    expect(navigateToMock).toHaveBeenCalledWith(`/teacher/puzzle/${SAVED.id}`, { replace: true })
    expect(wrapper.get('.puzzle-editor__notice--saved a').attributes('href')).toBe(`/play/${SAVED.shareToken}`)
  })

  it('загружает сохранённое поле и передаёт последнюю ревизию, при конфликте сохраняет правки в форме', async () => {
    const nextRevision = '2026-12-18T10:02:00.000Z'
    const get = vi.spyOn(puzzleApi, 'get').mockResolvedValue(SAVED)
    const update = vi.spyOn(puzzleApi, 'update')
      .mockImplementationOnce(async (_id, input) => ({ ...SAVED, ...input, updatedAt: nextRevision }))
      .mockRejectedValueOnce(new ApiError(412))
    const wrapper = await mountEditor(SAVED.id)
    const store = usePuzzleEditorStore()

    expect(get).toHaveBeenCalledWith(SAVED.id, 'access-1')
    expect(wrapper.get('.puzzle-editor__preview image').attributes('href')).toBe(IMAGE.url)
    expect(wrapper.findAll('.puzzle-editor__preview > path')).toHaveLength(16)
    await wrapper.get('#puzzle-title').setValue('Карта мира')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(update).toHaveBeenNthCalledWith(1, SAVED.id, expect.objectContaining({ title: 'Карта мира' }), 'access-1', SAVED.updatedAt)
    expect(store.isDirty).toBe(false)

    await wrapper.get('#puzzle-title').setValue('Новая карта')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(update).toHaveBeenNthCalledWith(2, SAVED.id, expect.objectContaining({ title: 'Новая карта' }), 'access-1', nextRevision)
    expect(store.saveStatus).toBe('conflict')
    expect(store.isDirty).toBe(true)
    expect(store.activity.title).toBe('Новая карта')
    expect(wrapper.find('.puzzle-editor__notice--saved').exists()).toBe(false)
  })
})
