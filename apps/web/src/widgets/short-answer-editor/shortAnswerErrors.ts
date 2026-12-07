import { MAX_SHORT_ANSWER_QUESTIONS, MIN_SHORT_ANSWER_QUESTIONS, SHORT_ANSWER_MAX_WORDS } from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.shortAnswerEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.shortAnswerEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.shortAnswerEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.shortAnswerEditor.errors.invalidChars' },
  { prefix: 'Answer must be at most', key: 'teacher.shortAnswerEditor.errors.tooManyWords', params: { max: SHORT_ANSWER_MAX_WORDS } },
  { prefix: 'Answer must be 1 to', key: 'teacher.shortAnswerEditor.errors.invalidAnswerWords', params: { max: SHORT_ANSWER_MAX_WORDS } },
  { prefix: 'Duplicate answer', key: 'teacher.shortAnswerEditor.errors.duplicateAnswer' },
  { prefix: 'Duplicate image', key: 'teacher.shortAnswerEditor.errors.duplicateImage' },
]

const QUESTIONS_MESSAGES: IssueMessage[] = [
  { prefix: 'At least', key: 'teacher.shortAnswerEditor.errors.questionsMin', params: { min: MIN_SHORT_ANSWER_QUESTIONS } },
  { prefix: 'At most', key: 'teacher.shortAnswerEditor.errors.questionsMax', params: { max: MAX_SHORT_ANSWER_QUESTIONS } },
]

export function issueText(key: string, error: FieldError, t: Translate): string {
  const table = key === 'questions' ? QUESTIONS_MESSAGES : FIELD_MESSAGES
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.shortAnswerEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}
