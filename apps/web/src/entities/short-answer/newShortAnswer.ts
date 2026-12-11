import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { ShortAnswerInput } from './types'

export function newShortAnswer(): ShortAnswerInput {
  return {
    title: '',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    questions: [{ text: '', imageId: null, answers: [''] }],
  }
}
