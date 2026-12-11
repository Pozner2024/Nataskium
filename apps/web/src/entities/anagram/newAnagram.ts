import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { AnagramInput } from './types'

export function newAnagram(): AnagramInput {
  return {
    title: '',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    items: [
      { word: '', hint: '' },
      { word: '', hint: '' },
    ],
  }
}
