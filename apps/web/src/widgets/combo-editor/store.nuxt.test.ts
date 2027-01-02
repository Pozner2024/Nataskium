import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vitest'
import { useComboEditorStore } from './store'

const WORD_BLOCK = {
  kind: 'missingletters' as const,
  answerMode: 'choices' as const,
  item: { word: 'молоко', hint: '', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['ю', 'э'] }] },
}

beforeEach(() => {
  setActivePinia(createPinia())
})

function distractorsOf(store: ReturnType<typeof useComboEditorStore>, index: number): string[][] {
  const block = store.activity.blocks[index]
  if (block?.kind !== 'missingletters') throw new Error('Expected missingletters block')
  return block.item.gaps.map((gap) => gap.distractors)
}

it('неверные варианты букв возвращаются после переключения на клавиатуру и обратно', () => {
  const store = useComboEditorStore()
  store.activity.blocks = [structuredClone(WORD_BLOCK)]

  store.setMissingLettersAnswerMode(0, 'keyboard')
  expect(distractorsOf(store, 0)).toEqual([[]])
  store.setMissingLettersAnswerMode(0, 'choices')

  expect(distractorsOf(store, 0)).toEqual([['ю', 'э']])
})

it('варианты возвращаются в свой блок, даже если блоки переставили', () => {
  const store = useComboEditorStore()
  const other = structuredClone(WORD_BLOCK)
  other.item.gaps[0]!.distractors = ['ы']
  store.activity.blocks = [structuredClone(WORD_BLOCK), other]
  store.setMissingLettersAnswerMode(0, 'keyboard')
  store.setMissingLettersAnswerMode(1, 'keyboard')

  store.moveBlock(0, 1)
  store.setMissingLettersAnswerMode(0, 'choices')
  store.setMissingLettersAnswerMode(1, 'choices')

  expect(distractorsOf(store, 0)).toEqual([['ы']])
  expect(distractorsOf(store, 1)).toEqual([['ю', 'э']])
})

it('для изменённого слова варианты подбираются заново', () => {
  const store = useComboEditorStore()
  store.activity.blocks = [structuredClone(WORD_BLOCK)]
  store.setMissingLettersAnswerMode(0, 'keyboard')
  store.setMissingLettersWord(0, 'малоко')
  store.setMissingLettersGaps(0, [{ start: 1, end: 2, distractors: [] }])
  store.setMissingLettersAnswerMode(0, 'choices')

  expect(distractorsOf(store, 0)[0]).not.toEqual(['ю', 'э'])
  expect(distractorsOf(store, 0)[0]!.length).toBeGreaterThan(0)
})
