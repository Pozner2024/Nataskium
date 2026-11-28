import {
  MAX_BLANK_WORD_LENGTH,
  MAX_FILL_BLANKS,
  MAX_FILL_BLANKS_TEXT_LENGTH,
  MIN_FILL_BLANKS,
} from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FillBlanksSyntaxErrorCode } from './fillBlanksParser'

export type FieldError = { message: string; partner?: number }

export const SYNTAX_ERROR_MESSAGES: Record<FillBlanksSyntaxErrorCode, string> = {
  emptyBlank: 'Syntax: empty blank',
  unclosedBracket: 'Syntax: unclosed bracket',
  strayBracket: 'Syntax: stray bracket',
  nestedBracket: 'Syntax: nested bracket',
  blankNewline: 'Syntax: blank newline',
}

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const SYNTAX_TABLE: IssueMessage[] = [
  { prefix: SYNTAX_ERROR_MESSAGES.emptyBlank, key: 'teacher.fillBlanksEditor.errors.emptyBlank' },
  { prefix: SYNTAX_ERROR_MESSAGES.unclosedBracket, key: 'teacher.fillBlanksEditor.errors.unclosedBracket' },
  { prefix: SYNTAX_ERROR_MESSAGES.strayBracket, key: 'teacher.fillBlanksEditor.errors.strayBracket' },
  { prefix: SYNTAX_ERROR_MESSAGES.nestedBracket, key: 'teacher.fillBlanksEditor.errors.nestedBracket' },
  { prefix: SYNTAX_ERROR_MESSAGES.blankNewline, key: 'teacher.fillBlanksEditor.errors.blankNewline' },
]

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.fillBlanksEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.fillBlanksEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.fillBlanksEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.fillBlanksEditor.errors.invalidChars' },
]

const BLANKS_LIST_MESSAGES: IssueMessage[] = [
  { prefix: 'At least', key: 'teacher.fillBlanksEditor.errors.blanksMin', params: { min: MIN_FILL_BLANKS } },
  { prefix: 'At most', key: 'teacher.fillBlanksEditor.errors.blanksMax', params: { max: MAX_FILL_BLANKS } },
]

const BLANK_ITEM_MESSAGES: IssueMessage[] = [
  { prefix: 'Text is required', key: 'teacher.fillBlanksEditor.errors.emptyBlank' },
  { prefix: 'Text must be at most', key: 'teacher.fillBlanksEditor.errors.blankTooLong', params: { max: MAX_BLANK_WORD_LENGTH } },
  { prefix: 'Text contains invalid characters', key: 'teacher.fillBlanksEditor.errors.blankInvalidChars' },
  { prefix: 'Duplicate text', key: 'teacher.fillBlanksEditor.errors.duplicate' },
]

const SEGMENTS_MESSAGES: IssueMessage[] = [
  { prefix: 'Text must contain at least one non-empty segment', key: 'teacher.fillBlanksEditor.errors.textSurroundingRequired' },
  { prefix: 'Total text length must be at most', key: 'teacher.fillBlanksEditor.errors.textTooLong', params: { max: MAX_FILL_BLANKS_TEXT_LENGTH } },
  { prefix: 'Text must be at most', key: 'teacher.fillBlanksEditor.errors.textTooLong', params: { max: MAX_FILL_BLANKS_TEXT_LENGTH } },
  { prefix: 'Text contains invalid characters', key: 'teacher.fillBlanksEditor.errors.invalidChars' },
  { prefix: 'Segments count must be blanks count plus one', key: 'teacher.fillBlanksEditor.errors.invalidText' },
]

function matchIssue(table: IssueMessage[], key: string, error: FieldError, t: Translate): string {
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.fillBlanksEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  const params = { ...match.params, ...(max ? { max: Number(max) } : {}) }
  return Object.keys(params).length > 0 ? t(match.key, params) : t(match.key)
}

// Тексты схем и синтаксиса скобок → сообщение у поля на языке интерфейса
export function issueText(key: string, error: FieldError, t: Translate): string {
  if (key === 'text') return matchIssue(SYNTAX_TABLE, key, error, t)
  if (key === 'blanks') return matchIssue(BLANKS_LIST_MESSAGES, key, error, t)
  if (key.startsWith('blanks.')) {
    if (error.partner !== undefined) {
      const index = Number(key.slice('blanks.'.length))
      return t('teacher.fillBlanksEditor.errors.duplicateBlank', { n: index + 1, partner: error.partner })
    }
    return matchIssue(BLANK_ITEM_MESSAGES, key, error, t)
  }
  if (key === 'segments' || key.startsWith('segments.')) return matchIssue(SEGMENTS_MESSAGES, key, error, t)
  return matchIssue(FIELD_MESSAGES, key, error, t)
}
