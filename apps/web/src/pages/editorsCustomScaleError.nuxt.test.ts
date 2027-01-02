import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ActivitySettings } from '@/features/activity-settings'
import { useAuthStore } from '@/features/auth'
import { useCrosswordEditorStore } from '@/widgets/crossword-editor'
import { useFillBlanksEditorStore } from '@/widgets/fill-blanks-editor'
import { useWordSearchEditorStore } from '@/widgets/word-search-editor'
import CrosswordEditorPage from './CrosswordEditorPage.vue'
import FillBlanksEditorPage from './FillBlanksEditorPage.vue'
import WordSearchEditorPage from './WordSearchEditorPage.vue'

const WORDS = ['КОТ', 'ТОК', 'КИТ']

let wrapper: VueWrapper | undefined

beforeEach(() => {
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

const EDITORS = [
  ['crossword', CrosswordEditorPage, () => {
    const store = useCrosswordEditorStore()
    store.applyGeneratedDraft({ title: 'Животные', items: WORDS.map((word) => ({ word, clue: word })) })
    return store
  }],
  ['word-search', WordSearchEditorPage, () => {
    const store = useWordSearchEditorStore()
    store.applyGeneratedDraft({ title: 'Животные', words: WORDS })
    return store
  }],
  ['fill-blanks', FillBlanksEditorPage, () => {
    const store = useFillBlanksEditorStore()
    Object.assign(store.fillBlanks, { title: 'Реки', text: 'Столица — [Париж], река — [Сена].' })
    return store
  }],
] as const

async function saveWithScale(
  Page: (typeof EDITORS)[number][1],
  fill: (typeof EDITORS)[number][2],
  customGradingScale: { minPercent: number; label: string }[],
) {
  wrapper = await mountSuspended(Page, { attachTo: document.body })
  await flushPromises()
  const store = fill()
  wrapper.getComponent(ActivitySettings).vm.$emit('update', { gradingScale: 'custom', customGradingScale })
  await flushPromises()
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  return store
}

describe.each(EDITORS)('%s: ошибка в своей шкале', (_name, Page, fill) => {
  it('у кнопки есть сообщение, фокус на поле без оценки, ошибка связана с полем', async () => {
    const store = await saveWithScale(Page, fill, [
      { minPercent: 90, label: 'A' },
      { minPercent: 50, label: '' },
      { minPercent: 0, label: 'C' },
    ])

    expect(store.saveStatus).toBe('invalid')
    const label = wrapper!.findAll('.custom-scale-editor__input:not(.custom-scale-editor__input--percent)')[1]!
    expect(document.activeElement).toBe(label.element)
    expect(wrapper!.findAll('.custom-scale-editor [aria-invalid="true"]')).toHaveLength(1)
    const error = document.getElementById(label.attributes('aria-describedby')!)
    expect(error?.textContent?.trim()).not.toBe('')
  })

  it('повтор нуля отмечает доступное поле, а не заблокированную нижнюю строку', async () => {
    await saveWithScale(Page, fill, [
      { minPercent: 90, label: 'A' },
      { minPercent: 0, label: 'B' },
      { minPercent: 0, label: 'C' },
    ])

    const percents = wrapper!.findAll('.custom-scale-editor__input--percent')
    expect(percents.map((field) => field.attributes('aria-invalid'))).toEqual(['false', 'true', 'false'])
    expect(document.activeElement).toBe(percents[1]!.element)
  })
})

it('crossword: исправленное слово не попадает в сообщение об ошибке шкалы', async () => {
  const store = await saveWithScale(EDITORS[0][1], EDITORS[0][2], [{ minPercent: 90, label: 'A' }, { minPercent: 0, label: 'C' }])
  store.saveStatus = 'idle'
  store.fieldErrors = { 'items.1.word': { message: 'Duplicate word' } }
  wrapper!.getComponent(ActivitySettings).vm.$emit('update', { customGradingScale: [{ minPercent: 90, label: '' }, { minPercent: 0, label: 'C' }] })
  await flushPromises()

  await wrapper!.get('form').trigger('submit')
  await flushPromises()

  expect(store.saveStatus).toBe('invalid')
  expect(useCrosswordEditorStore().invalidWords).toEqual([])
})
