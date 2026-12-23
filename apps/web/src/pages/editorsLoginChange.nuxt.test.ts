import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/features/auth'
import { useAnagramEditorStore } from '@/widgets/anagram-editor'
import { useComboEditorStore } from '@/widgets/combo-editor'
import { useCrosswordEditorStore } from '@/widgets/crossword-editor'
import { useFillBlanksEditorStore } from '@/widgets/fill-blanks-editor'
import { useFlipPairsEditorStore } from '@/widgets/flip-pairs-editor'
import { useGroupSortEditorStore } from '@/widgets/group-sort-editor'
import { useMatchingEditorStore } from '@/widgets/matching-editor'
import { useMissingLettersEditorStore } from '@/widgets/missing-letters-editor'
import { usePuzzleEditorStore } from '@/widgets/puzzle-editor'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import { useRankOrderEditorStore } from '@/widgets/rank-order-editor'
import { useShortAnswerEditorStore } from '@/widgets/short-answer-editor'
import { useTrueFalseEditorStore } from '@/widgets/true-false-editor'
import { useWordSearchEditorStore } from '@/widgets/word-search-editor'

const STORES = {
  useAnagramEditorStore,
  useComboEditorStore,
  useCrosswordEditorStore,
  useFillBlanksEditorStore,
  useFlipPairsEditorStore,
  useGroupSortEditorStore,
  useMatchingEditorStore,
  useMissingLettersEditorStore,
  usePuzzleEditorStore,
  useQuizEditorStore,
  useRankOrderEditorStore,
  useShortAnswerEditorStore,
  useTrueFalseEditorStore,
  useWordSearchEditorStore,
}
const DRAFT_ID = 'draft-of-first-teacher'

function session(id: string) {
  return { accessToken: `access-${id}`, teacher: { id, email: `${id}@example.test`, displayName: id, hasPassword: true, hasGoogle: false } }
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().setSession(session('t1'))
})

describe('редакторы при смене входа', () => {
  it.each(Object.entries(STORES))('%s: черновик не достаётся следующему учителю', (_name, useStore) => {
    const store = useStore()
    store.handoverId = DRAFT_ID

    useAuthStore().setSession(session('t2'))

    expect(store.handoverId).toBeNull()
  })

  it.each(Object.entries(STORES))('%s: продление того же входа черновик не трогает', (_name, useStore) => {
    const store = useStore()
    store.handoverId = DRAFT_ID

    useAuthStore().setSession(session('t1'), 'refresh')

    expect(store.handoverId).toBe(DRAFT_ID)
  })
})
