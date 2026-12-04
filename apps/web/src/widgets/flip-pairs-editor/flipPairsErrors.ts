import { MAX_FLIP_PAIRS, MIN_FLIP_PAIRS } from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.flipPairsEditor.errors.groupRequired' },
  { prefix: 'Text or image is required', key: 'teacher.flipPairsEditor.errors.textOrImage' },
  { prefix: 'Text is required', key: 'teacher.flipPairsEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.flipPairsEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.flipPairsEditor.errors.invalidChars' },
  { prefix: 'Duplicate card', key: 'teacher.flipPairsEditor.errors.duplicateCard' },
  { prefix: 'Duplicate image', key: 'teacher.flipPairsEditor.errors.duplicateImage' },
]

const CARDS_MESSAGES: IssueMessage[] = [
  { prefix: 'At least', key: 'teacher.flipPairsEditor.errors.cardsMin', params: { min: MIN_FLIP_PAIRS } },
  { prefix: 'At most', key: 'teacher.flipPairsEditor.errors.cardsMax', params: { max: MAX_FLIP_PAIRS } },
]

export function issueText(key: string, error: FieldError, t: Translate): string {
  const table = key === 'cards' ? CARDS_MESSAGES : FIELD_MESSAGES
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.flipPairsEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}
