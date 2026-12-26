import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { imageApi, type UploadedImage } from '@/entities/quiz'
import { useAuthStore } from '@/features/auth'
import { ImageField } from '@/features/image-field'
import ComboEditorPage from './ComboEditorPage.vue'
import FlipPairsEditorPage from './FlipPairsEditorPage.vue'
import MissingLettersEditorPage from './MissingLettersEditorPage.vue'
import RankOrderEditorPage from './RankOrderEditorPage.vue'
import ShortAnswerEditorPage from './ShortAnswerEditorPage.vue'

const TEACHER = { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false }
const IMAGE = { id: '1b2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f', url: 'https://storage.example.test/qa.webp' }
const NATURAL_SIZE = 1000

const EDITORS = [
  ['combo', ComboEditorPage],
  ['flip-pairs', FlipPairsEditorPage],
  ['missing-letters', MissingLettersEditorPage],
  ['rank-order', RankOrderEditorPage],
  ['short-answer', ShortAnswerEditorPage],
] as const

const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  vi.restoreAllMocks()
  useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
  // Окно обрезки открывает файл как картинку: в happy-dom это подменено
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:qa-source')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue(undefined)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(NATURAL_SIZE)
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(NATURAL_SIZE)
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

function isUnloadBlocked(): boolean {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('Редакторы: сохранение во время загрузки картинки', () => {
  it.each(EDITORS)('%s: сохранить и уйти без вопроса нельзя, пока картинка загружается', async (name, Page) => {
    const upload = Promise.withResolvers<UploadedImage>()
    vi.spyOn(imageApi, 'upload').mockReturnValue(upload.promise)
    const wrapper = await mountSuspended(Page)
    mounted.push(wrapper)
    await flushPromises()
    // В «Пропущенных буквах» поле картинки открывается кнопкой, в комбинированном — вместе с первым блоком
    if (!wrapper.findComponent(ImageField).exists()) {
      await wrapper.findAll('button').find((button) => button.text() === '+ Картинка')?.trigger('click')
    }
    const save = () => wrapper.get<HTMLButtonElement>(`.${name}-editor__save`).element
    expect(save().disabled).toBe(false)
    expect(isUnloadBlocked()).toBe(false)

    const field = wrapper.getComponent(ImageField)
    const files = Object.assign([new File([new Uint8Array(3)], 'qa.png', { type: 'image/png' })], { item: () => null })
    await field.trigger('drop', { dataTransfer: { files } })
    await flushPromises()
    await field.findAll('.app-dialog__actions button').find((button) => button.text() === 'Не обрезать')!.trigger('click')
    await flushPromises()

    expect(save().disabled).toBe(true)
    expect(isUnloadBlocked()).toBe(true)

    upload.resolve(IMAGE)
    await flushPromises()
    expect(save().disabled).toBe(false)
  })
})
