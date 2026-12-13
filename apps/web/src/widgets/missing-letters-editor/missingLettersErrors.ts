import {
  MAX_MISSING_LETTERS_GAP_LENGTH,
  MAX_MISSING_LETTERS_GAPS_PER_WORD,
  MAX_MISSING_LETTERS_OPTION_LENGTH,
  MAX_MISSING_LETTERS_TEXT_GAPS,
  MAX_MISSING_LETTERS_TEXT_LENGTH,
  MAX_MISSING_LETTERS_TOTAL_GAPS,
  MAX_MISSING_LETTERS_WORDS,
  MIN_MISSING_LETTERS_DISTRACTORS,
  MIN_MISSING_LETTERS_GAP_LENGTH,
  MIN_MISSING_LETTERS_GAPS_PER_WORD,
  MIN_MISSING_LETTERS_TEXT_GAPS,
  MIN_MISSING_LETTERS_WORDS,
  MISSING_LETTERS_HINT_MAX_LENGTH,
  MISSING_LETTERS_WORD_MAX_LENGTH,
  MISSING_LETTERS_WORD_MIN_LENGTH,
} from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.missingLettersEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.missingLettersEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.missingLettersEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.missingLettersEditor.errors.invalidChars' },
  {
    prefix: 'Word must be',
    key: 'teacher.missingLettersEditor.errors.wordLength',
    params: { min: MISSING_LETTERS_WORD_MIN_LENGTH, max: MISSING_LETTERS_WORD_MAX_LENGTH },
  },
  {
    prefix: 'Hint must be at most',
    key: 'teacher.missingLettersEditor.errors.hintTooLong',
    params: { max: MISSING_LETTERS_HINT_MAX_LENGTH },
  },
  {
    prefix: 'Text must be',
    key: 'teacher.missingLettersEditor.errors.textLength',
    params: { min: MISSING_LETTERS_WORD_MIN_LENGTH, max: MAX_MISSING_LETTERS_TEXT_LENGTH },
  },
  {
    prefix: `At least ${MIN_MISSING_LETTERS_WORDS} words`,
    key: 'teacher.missingLettersEditor.errors.wordsMin',
    params: { min: MIN_MISSING_LETTERS_WORDS },
  },
  {
    prefix: `At most ${MAX_MISSING_LETTERS_WORDS} words`,
    key: 'teacher.missingLettersEditor.errors.wordsMax',
    params: { max: MAX_MISSING_LETTERS_WORDS },
  },
  {
    prefix: `At most ${MAX_MISSING_LETTERS_TOTAL_GAPS} gaps`,
    key: 'teacher.missingLettersEditor.errors.totalGapsMax',
    params: { max: MAX_MISSING_LETTERS_TOTAL_GAPS },
  },
  {
    prefix: `At least ${MIN_MISSING_LETTERS_GAPS_PER_WORD} gap`,
    key: 'teacher.missingLettersEditor.errors.wordGapsMin',
    params: { min: MIN_MISSING_LETTERS_GAPS_PER_WORD },
  },
  {
    prefix: `At most ${MAX_MISSING_LETTERS_GAPS_PER_WORD} gaps`,
    key: 'teacher.missingLettersEditor.errors.wordGapsMax',
    params: { max: MAX_MISSING_LETTERS_GAPS_PER_WORD },
  },
  {
    prefix: `At least ${MIN_MISSING_LETTERS_TEXT_GAPS} gaps`,
    key: 'teacher.missingLettersEditor.errors.textGapsMin',
    params: { min: MIN_MISSING_LETTERS_TEXT_GAPS },
  },
  {
    prefix: `At most ${MAX_MISSING_LETTERS_TEXT_GAPS} gaps`,
    key: 'teacher.missingLettersEditor.errors.textGapsMax',
    params: { max: MAX_MISSING_LETTERS_TEXT_GAPS },
  },
  {
    prefix: 'Gap length must be',
    key: 'teacher.missingLettersEditor.errors.gapLength',
    params: { min: MIN_MISSING_LETTERS_GAP_LENGTH, max: MAX_MISSING_LETTERS_GAP_LENGTH },
  },
  { prefix: 'Word must keep at least one visible letter', key: 'teacher.missingLettersEditor.errors.needVisibleLetter' },
  { prefix: 'Gap must contain only letters', key: 'teacher.missingLettersEditor.errors.gapOnlyLetters' },
  {
    prefix: 'Option must be',
    key: 'teacher.missingLettersEditor.errors.optionLength',
    params: { min: MIN_MISSING_LETTERS_GAP_LENGTH, max: MAX_MISSING_LETTERS_OPTION_LENGTH },
  },
  { prefix: 'Option must contain only letters', key: 'teacher.missingLettersEditor.errors.optionOnlyLetters' },
  {
    prefix: `At least ${MIN_MISSING_LETTERS_DISTRACTORS} distractor`,
    key: 'teacher.missingLettersEditor.errors.distractorsMin',
    params: { min: MIN_MISSING_LETTERS_DISTRACTORS },
  },
  { prefix: 'Duplicate or matching distractor', key: 'teacher.missingLettersEditor.errors.duplicateDistractor' },
  { prefix: 'Duplicate image', key: 'teacher.missingLettersEditor.errors.duplicateImage' },
]

export function issueText(_key: string, error: FieldError, t: Translate): string {
  const match = MESSAGES.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.missingLettersEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}
