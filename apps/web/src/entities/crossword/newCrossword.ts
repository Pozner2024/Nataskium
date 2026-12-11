import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_CROSSWORD_WORDS } from '@nataskium/shared/schemas'
import type { CrosswordDraftItem } from '@nataskium/shared/crossword'
import type { CrosswordInput } from './types'

export type CrosswordEditorDraft = Omit<CrosswordInput, 'content'> & {
  items: CrosswordDraftItem[]
}

export function newCrosswordDraft(): CrosswordEditorDraft {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    items: Array.from({ length: MIN_CROSSWORD_WORDS }, () => ({ word: '', clue: '' })),
  }
}
