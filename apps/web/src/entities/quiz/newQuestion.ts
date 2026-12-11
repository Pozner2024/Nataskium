import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { QuizInput, QuizQuestion } from './types'

const NEW_QUESTION_OPTIONS_COUNT = 4

// Первый вариант верный: вопрос сразу проходит проверку «хотя бы один верный и один неверный»
export function newQuestion(): QuizQuestion {
  return {
    text: '',
    imageId: null,
    options: Array.from({ length: NEW_QUESTION_OPTIONS_COUNT }, (_, index) => ({ text: '', imageId: null, isCorrect: index === 0 })),
  }
}

export function newQuiz(): QuizInput {
  return {
    title: '',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    questions: [newQuestion()],
  }
}
