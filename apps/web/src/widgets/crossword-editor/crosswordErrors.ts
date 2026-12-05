import {
  CROSSWORD_CLUE_MAX_LENGTH,
  CROSSWORD_WORD_MAX_LENGTH,
  CROSSWORD_WORD_MIN_LENGTH,
  MAX_CROSSWORD_WORDS,
  MIN_CROSSWORD_WORDS,
  QUIZ_TITLE_MAX_LENGTH,
} from '@nataskium/shared/schemas'
import type { FieldError } from './store'

type Translate = (key: string, params?: Record<string, unknown>) => string

export function issueText(path: string, error: FieldError, t: Translate): string {
  const { message } = error
  if (message.includes('invalid characters')) return t('teacher.crosswordEditor.errors.invalid')
  if (path === 'title') {
    if (message.includes('at most')) return t('teacher.crosswordEditor.errors.titleTooLong', { max: QUIZ_TITLE_MAX_LENGTH })
    return t('teacher.crosswordEditor.errors.titleRequired')
  }
  if (path === 'group') return t('teacher.crosswordEditor.errors.groupRequired')
  if (message === 'Duplicate word') return t('teacher.crosswordEditor.errors.duplicateWord')
  if (message === 'Words must form a connected crossword') return t('teacher.crosswordEditor.errors.unconnected')
  if (message === 'Word must contain only letters') return t('teacher.crosswordEditor.errors.lettersOnly')
  if (message.includes('between')) {
    return t('teacher.crosswordEditor.errors.wordLength', { min: CROSSWORD_WORD_MIN_LENGTH, max: CROSSWORD_WORD_MAX_LENGTH })
  }
  if (message === 'Word is required') return t('teacher.crosswordEditor.errors.wordRequired')
  if (message.includes('At least')) return t('teacher.crosswordEditor.errors.tooFewWords', { min: MIN_CROSSWORD_WORDS })
  if (message.includes('At most')) return t('teacher.crosswordEditor.errors.tooManyWords', { max: MAX_CROSSWORD_WORDS })
  if (path.endsWith('.clue')) {
    if (message.includes('at most')) return t('teacher.crosswordEditor.errors.clueTooLong', { max: CROSSWORD_CLUE_MAX_LENGTH })
    return t('teacher.crosswordEditor.errors.clueRequired')
  }
  return t('teacher.crosswordEditor.errors.invalid')
}
