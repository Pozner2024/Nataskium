import {
  ANAGRAM_WORD_MIN_LENGTH,
  MAX_COMBO_BLOCKS,
  MAX_MISSING_LETTERS_GAP_LENGTH,
  MAX_MISSING_LETTERS_GAPS_PER_WORD,
  MAX_MISSING_LETTERS_OPTION_LENGTH,
  MAX_RANK_ORDER_ITEMS,
  MIN_COMBO_BLOCKS,
  MIN_MISSING_LETTERS_DISTRACTORS,
  MIN_MISSING_LETTERS_GAP_LENGTH,
  MIN_MISSING_LETTERS_GAPS_PER_WORD,
  MIN_RANK_ORDER_ITEMS,
  MISSING_LETTERS_HINT_MAX_LENGTH,
  MISSING_LETTERS_WORD_MAX_LENGTH,
  MISSING_LETTERS_WORD_MIN_LENGTH,
  SHORT_ANSWER_MAX_WORDS,
} from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.comboEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.comboEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.comboEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.comboEditor.errors.invalidChars' },
  { prefix: 'Text or image is required', key: 'teacher.comboEditor.errors.textOrImage' },
  { prefix: 'Duplicate text option', key: 'teacher.quizEditor.errors.duplicateOption' },
  { prefix: 'At least one option must be correct', key: 'teacher.comboEditor.errors.needCorrectOption' },
  { prefix: 'At least one option must be incorrect', key: 'teacher.comboEditor.errors.needIncorrectOption' },
  { prefix: 'Answer must be at most', key: 'teacher.shortAnswerEditor.errors.tooManyWords', params: { max: SHORT_ANSWER_MAX_WORDS } },
  { prefix: 'Answer must be 1 to', key: 'teacher.shortAnswerEditor.errors.invalidAnswerWords', params: { max: SHORT_ANSWER_MAX_WORDS } },
  { prefix: 'Duplicate answer', key: 'teacher.shortAnswerEditor.errors.duplicateAnswer' },
  { prefix: 'Duplicate item', key: 'teacher.rankOrderEditor.errors.duplicateItem' },
  { prefix: 'Duplicate image', key: 'teacher.comboEditor.errors.duplicateImage' },
  { prefix: 'Word must not contain spaces', key: 'teacher.anagramEditor.errors.noSpaces' },
  { prefix: 'Word must be at least', key: 'teacher.anagramEditor.errors.wordMin', params: { min: ANAGRAM_WORD_MIN_LENGTH } },
  { prefix: 'Word must have at least 2 different characters', key: 'teacher.anagramEditor.errors.distinctChars' },
  {
    prefix: `Word must be ${MISSING_LETTERS_WORD_MIN_LENGTH} to `,
    key: 'teacher.missingLettersEditor.errors.wordLength',
    params: { min: MISSING_LETTERS_WORD_MIN_LENGTH, max: MISSING_LETTERS_WORD_MAX_LENGTH },
  },
  {
    prefix: 'Hint must be at most',
    key: 'teacher.missingLettersEditor.errors.hintTooLong',
    params: { max: MISSING_LETTERS_HINT_MAX_LENGTH },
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
  {
    prefix: `At least ${MIN_RANK_ORDER_ITEMS} items`,
    key: 'teacher.rankOrderEditor.errors.itemsMin',
    params: { min: MIN_RANK_ORDER_ITEMS },
  },
  {
    prefix: `At most ${MAX_RANK_ORDER_ITEMS} items`,
    key: 'teacher.rankOrderEditor.errors.itemsMax',
    params: { max: MAX_RANK_ORDER_ITEMS },
  },
  { prefix: 'Duplicate threshold', key: 'teacher.customScale.errors.duplicatePercent' },
  { prefix: 'Threshold for 0%', key: 'teacher.customScale.errors.zeroRequired' },
]

const BLOCKS_MESSAGES: IssueMessage[] = [
  { prefix: 'At least', key: 'teacher.comboEditor.errors.blocksMin', params: { min: MIN_COMBO_BLOCKS } },
  { prefix: 'At most', key: 'teacher.comboEditor.errors.blocksMax', params: { max: MAX_COMBO_BLOCKS } },
]

export function issueText(key: string, error: FieldError, t: Translate): string {
  const table = key === 'blocks' ? BLOCKS_MESSAGES : FIELD_MESSAGES
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.comboEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}

// Одно поле — один адрес ошибки: по нему поле и текст ошибки связываются через aria-describedby
export function comboErrorId(key: string): string {
  return `combo-error-${key.replaceAll('.', '-')}`
}
