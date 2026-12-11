import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY } from '@nataskium/shared/schemas'
import type { ComboBlock, ComboBlockKind, ComboInput } from './types'

export function createEmptyComboBlock(kind: ComboBlockKind): ComboBlock {
  switch (kind) {
    case 'quiz':
      return {
        kind: 'quiz',
        question: {
          text: '',
          imageId: null,
          options: [
            { text: '', isCorrect: true, imageId: null },
            { text: '', isCorrect: false, imageId: null },
          ],
        },
      }
    case 'truefalse':
      return { kind: 'truefalse', item: { statement: '', answer: true } }
    case 'shortanswer':
      return { kind: 'shortanswer', question: { text: '', imageId: null, answers: [''] } }
    case 'anagram':
      return { kind: 'anagram', item: { word: '', hint: '' } }
  }
}

export function newCombo(): ComboInput {
  return {
    title: '',
    showAnswers: true,
    shuffleQuestions: false,
    gradingScale: null,
    customGradingScale: null,
    group: DEFAULT_GROUP_SLUG,
    timer: { mode: 'none' },
    introTheme: DEFAULT_INTRO_THEME_KEY,
    blocks: [createEmptyComboBlock('quiz'), createEmptyComboBlock('shortanswer')],
  }
}
