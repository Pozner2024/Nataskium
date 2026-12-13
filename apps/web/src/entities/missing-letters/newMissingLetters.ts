import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { MissingLettersInput, MissingLettersWordItem } from './types'

export function newMissingLettersWord(): MissingLettersWordItem {
  return { word: '', hint: '', imageId: null, gaps: [] }
}

export function newMissingLetters(): MissingLettersInput {
  return {
    title: '',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    content: {
      format: 'words',
      answerMode: 'choices',
      items: [newMissingLettersWord(), newMissingLettersWord()],
    },
  }
}
