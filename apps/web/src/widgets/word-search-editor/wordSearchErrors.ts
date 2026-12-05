import {
  MAX_WORD_SEARCH_WORDS,
  MIN_WORD_SEARCH_WORDS,
  QUIZ_TITLE_MAX_LENGTH,
  WORD_SEARCH_WORD_MAX_LENGTH,
  WORD_SEARCH_WORD_MIN_LENGTH,
} from '@nataskium/shared/schemas'
import type { FieldError } from './store'

type Translate = (key: string, params?: Record<string, unknown>) => string

export function issueText(path: string, error: FieldError, t: Translate): string {
  const { message } = error
  if (message.includes('invalid characters')) return t('teacher.wordSearchEditor.errors.invalid')
  if (path === 'title') {
    if (message.includes('at most')) return t('teacher.wordSearchEditor.errors.titleTooLong', { max: QUIZ_TITLE_MAX_LENGTH })
    return t('teacher.wordSearchEditor.errors.titleRequired')
  }
  if (path === 'group') return t('teacher.wordSearchEditor.errors.groupRequired')
  if (message === 'Duplicate word') return t('teacher.wordSearchEditor.errors.duplicateWord')
  if (message === 'Word must contain only letters') return t('teacher.wordSearchEditor.errors.lettersOnly')
  if (message.includes('between')) {
    return t('teacher.wordSearchEditor.errors.wordLength', {
      min: WORD_SEARCH_WORD_MIN_LENGTH,
      max: WORD_SEARCH_WORD_MAX_LENGTH,
    })
  }
  if (message === 'Word is required') return t('teacher.wordSearchEditor.errors.wordRequired')
  if (message.includes('At least')) return t('teacher.wordSearchEditor.errors.tooFewWords', { min: MIN_WORD_SEARCH_WORDS })
  if (message.includes('At most')) return t('teacher.wordSearchEditor.errors.tooManyWords', { max: MAX_WORD_SEARCH_WORDS })
  return t('teacher.wordSearchEditor.errors.invalid')
}
