import { MAX_RANK_ORDER_ITEMS, MIN_RANK_ORDER_ITEMS } from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.rankOrderEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.rankOrderEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.rankOrderEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.rankOrderEditor.errors.invalidChars' },
  { prefix: 'Duplicate item', key: 'teacher.rankOrderEditor.errors.duplicateItem' },
  { prefix: 'Duplicate image', key: 'teacher.rankOrderEditor.errors.duplicateImage' },
]

const ITEMS_MESSAGES: IssueMessage[] = [
  { prefix: 'At least', key: 'teacher.rankOrderEditor.errors.itemsMin', params: { min: MIN_RANK_ORDER_ITEMS } },
  { prefix: 'At most', key: 'teacher.rankOrderEditor.errors.itemsMax', params: { max: MAX_RANK_ORDER_ITEMS } },
]

export function issueText(key: string, error: FieldError, t: Translate): string {
  const table = key === 'items' ? ITEMS_MESSAGES : FIELD_MESSAGES
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.rankOrderEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}
