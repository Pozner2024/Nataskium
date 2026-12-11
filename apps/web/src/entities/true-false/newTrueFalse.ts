import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_TRUE_FALSE_ITEMS } from '@nataskium/shared/schemas'
import type { TrueFalseDraft, TrueFalseDraftItem } from './types'

export function newItem(): TrueFalseDraftItem {
  return { statement: '', answer: null }
}

// Сразу минимум утверждений
export function newTrueFalse(): TrueFalseDraft {
  return {
    title: '',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    items: Array.from({ length: MIN_TRUE_FALSE_ITEMS }, newItem),
  }
}
