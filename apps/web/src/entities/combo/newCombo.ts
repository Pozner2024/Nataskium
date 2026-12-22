import { DEFAULT_GROUP_SLUG, DEFAULT_INTRO_THEME_KEY, MIN_RANK_ORDER_ITEMS } from '@nataskium/shared/schemas'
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
    case 'missingletters':
      return {
        kind: 'missingletters',
        answerMode: 'keyboard',
        item: { word: '', hint: '', imageId: null, gaps: [] },
      }
    case 'rankorder':
      return {
        kind: 'rankorder',
        content: {
          prompt: '',
          startLabel: '',
          endLabel: '',
          items: Array.from({ length: MIN_RANK_ORDER_ITEMS }, () => ({ text: '', imageId: null })),
        },
      }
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
