import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearNuxtState } from '#imports'
import { libraryApi } from '@/entities/library'
import { GroupSelect } from '@/features/activity-settings'
import { useAuthStore } from '@/features/auth'
import { useComboEditorStore } from '@/widgets/combo-editor'
import { useMissingLettersEditorStore } from '@/widgets/missing-letters-editor'
import AnagramEditorPage from './AnagramEditorPage.vue'
import ComboEditorPage from './ComboEditorPage.vue'
import CrosswordEditorPage from './CrosswordEditorPage.vue'
import FillBlanksEditorPage from './FillBlanksEditorPage.vue'
import FlipPairsEditorPage from './FlipPairsEditorPage.vue'
import GroupSortEditorPage from './GroupSortEditorPage.vue'
import MatchingEditorPage from './MatchingEditorPage.vue'
import MissingLettersEditorPage from './MissingLettersEditorPage.vue'
import PuzzleEditorPage from './PuzzleEditorPage.vue'
import QuizEditorPage from './QuizEditorPage.vue'
import RankOrderEditorPage from './RankOrderEditorPage.vue'
import ShortAnswerEditorPage from './ShortAnswerEditorPage.vue'
import TrueFalseEditorPage from './TrueFalseEditorPage.vue'
import WordSearchEditorPage from './WordSearchEditorPage.vue'

const EDITORS = [
  ['anagram', AnagramEditorPage],
  ['combo', ComboEditorPage],
  ['crossword', CrosswordEditorPage],
  ['fill-blanks', FillBlanksEditorPage],
  ['flip-pairs', FlipPairsEditorPage],
  ['group-sort', GroupSortEditorPage],
  ['matching', MatchingEditorPage],
  ['missing-letters', MissingLettersEditorPage],
  ['puzzle', PuzzleEditorPage],
  ['quiz', QuizEditorPage],
  ['rank-order', RankOrderEditorPage],
  ['short-answer', ShortAnswerEditorPage],
  ['true-false', TrueFalseEditorPage],
  ['word-search', WordSearchEditorPage],
] as const

const TEACHER = { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false }
// Здесь раздел проверяется после слов: пустые слова дают ошибку раньше
const WORDS_FIRST = ['crossword', 'word-search']
const TOO_LONG = 'я'.repeat(1000)

let wrapper: VueWrapper | undefined

beforeEach(() => {
  useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
  // Без разделов поле «Раздел библиотеки» не рисуется, и его ошибка осталась бы непроверенной
  clearNuxtState('library-groups')
  vi.spyOn(libraryApi, 'groups').mockResolvedValue({
    groups: [{ slug: 'other', names: { ru: 'Другое', en: 'Other', de: 'Andere', fr: 'Autre' } }],
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  clearNuxtState('library-groups')
  vi.restoreAllMocks()
})

function invalidFields(): Element[] {
  return [...document.querySelectorAll('form [aria-invalid="true"]')]
}

// Описание бывает у самого поля или у группы переключателей вокруг него
function describedText(field: Element): string {
  const ids = field.closest('[aria-describedby]')?.getAttribute('aria-describedby') ?? ''
  return ids.split(' ').map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' ').trim()
}

async function save(): Promise<void> {
  await wrapper!.get('form').trigger('submit')
  await flushPromises()
}

describe('Ошибки сохранения в редакторах', () => {
  it.each(EDITORS)('%s: фокус на первом неверном поле, у каждого неверного поля прочитывается ошибка', async (name, Page) => {
    wrapper = await mountSuspended(Page, { attachTo: document.body })
    await flushPromises()
    wrapper.getComponent(GroupSelect).vm.$emit('change', 'неверный раздел')

    await save()

    const fields = invalidFields()
    expect(fields.length).toBeGreaterThan(0)
    if (!WORDS_FIRST.includes(name)) expect(fields.map((field) => field.id)).toContain('quiz-group')
    expect(document.activeElement).toBe(fields[0])
    expect(fields.filter((field) => describedText(field) === '').map((field) => field.outerHTML)).toEqual([])
  })

  it.each([
    ['crossword', CrosswordEditorPage, 'cw'],
    ['word-search', WordSearchEditorPage, 'ws'],
  ] as const)('%s: ошибка раздела прочитывается вместе с полем', async (_name, Page, prefix) => {
    wrapper = await mountSuspended(Page, { attachTo: document.body })
    await flushPromises()
    wrapper.getComponent(GroupSelect).vm.$emit('change', 'неверный раздел')
    await wrapper.get('input[type="text"]').setValue('Животные')
    for (const [index, word] of ['КОТ', 'ТОК', 'КИТ'].entries()) {
      await wrapper.get(`#${prefix}-word-${index}`).setValue(word)
      if (prefix === 'cw') await wrapper.get(`#cw-clue-${index}`).setValue('Подсказка')
    }

    await save()

    expect(invalidFields().map((field) => field.id)).toEqual(['quiz-group'])
    expect(describedText(document.getElementById('quiz-group')!)).toBe('Выберите раздел библиотеки')
  })

  it('комбо: ошибка связана с полем в блоке каждого вида', async () => {
    wrapper = await mountSuspended(ComboEditorPage, { attachTo: document.body })
    await flushPromises()
    const store = useComboEditorStore()
    store.activity.title = 'Комбо'
    store.activity.group = 'grades1to4'
    store.activity.blocks = [
      { kind: 'quiz', question: { text: '', imageId: null, options: [{ text: '', imageId: null, isCorrect: true }, { text: '', imageId: null, isCorrect: false }] } },
      { kind: 'truefalse', item: { statement: '', answer: true } },
      { kind: 'shortanswer', question: { text: '', imageId: null, answers: ['', TOO_LONG] } },
      { kind: 'anagram', item: { word: '', hint: TOO_LONG } },
      { kind: 'missingletters', answerMode: 'choices', item: { word: 'молоко', hint: TOO_LONG, imageId: null, gaps: [{ start: 1, end: 2, distractors: ['1'] }] } },
      { kind: 'missingletters', answerMode: 'keyboard', item: { word: '', hint: '', imageId: null, gaps: [] } },
      { kind: 'rankorder', content: { prompt: TOO_LONG, startLabel: TOO_LONG, endLabel: TOO_LONG, items: [{ text: '', imageId: null }, { text: '', imageId: null }, { text: '', imageId: null }] } },
    ]
    await flushPromises()

    await save()

    const fields = invalidFields()
    expect(fields.length).toBeGreaterThan(12)
    expect(fields.filter((field) => describedText(field) === '').map((field) => field.outerHTML)).toEqual([])
  })

  it('пропущенные буквы: ошибка связана с подсказкой и с лишним вариантом', async () => {
    wrapper = await mountSuspended(MissingLettersEditorPage, { attachTo: document.body })
    await flushPromises()
    const store = useMissingLettersEditorStore()
    store.activity.content = {
      format: 'words',
      answerMode: 'choices',
      items: [{ word: 'молоко', hint: TOO_LONG, imageId: null, gaps: [{ start: 1, end: 2, distractors: ['1'] }] }],
    }
    await flushPromises()

    await save()

    const fields = invalidFields()
    expect(fields.length).toBeGreaterThan(1)
    expect(fields.filter((field) => describedText(field) === '').map((field) => field.outerHTML)).toEqual([])
  })
})
