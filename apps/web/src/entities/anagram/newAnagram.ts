import { DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { AnagramInput } from './types'

export function newAnagram(): AnagramInput {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    group: '',
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    items: [
      { word: '', hint: '' },
      { word: '', hint: '' },
    ],
  }
}
