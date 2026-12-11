import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_WORD_SEARCH_WORDS } from '@nataskium/shared/schemas'
import type { WordSearchInput } from './types'

export type WordSearchEditorDraft = Omit<WordSearchInput, 'content'> & {
  allowDiagonals: boolean
  words: string[]
}

export function newWordSearchDraft(): WordSearchEditorDraft {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    allowDiagonals: false,
    words: Array.from({ length: MIN_WORD_SEARCH_WORDS }, () => ''),
  }
}
