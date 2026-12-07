import { DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { ShortAnswerInput } from './types'

export function newShortAnswer(): ShortAnswerInput {
  return {
    title: '',
    showAnswers: true,
    gradingScale: null,
    group: '',
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    questions: [{ text: '', imageId: null, answers: [''] }],
  }
}
