import { MAX_COMBO_BLOCKS, MIN_COMBO_BLOCKS, SHORT_ANSWER_MAX_WORDS } from '@nataskium/shared/schemas'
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
  { prefix: 'Duplicate image', key: 'teacher.comboEditor.errors.duplicateImage' },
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
