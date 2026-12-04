import {
  MAX_GROUP_SORT_GROUPS,
  MAX_GROUP_SORT_ITEMS_PER_GROUP,
  MAX_GROUP_SORT_TOTAL_ITEMS,
  MIN_GROUP_SORT_GROUPS,
  MIN_GROUP_SORT_ITEMS_PER_GROUP,
  MIN_GROUP_SORT_TOTAL_ITEMS,
} from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.groupSortEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.groupSortEditor.errors.required' },
  { prefix: 'Text must be at most', key: 'teacher.groupSortEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.groupSortEditor.errors.invalidChars' },
  { prefix: 'Duplicate group name', key: 'teacher.groupSortEditor.errors.duplicateGroup' },
  { prefix: 'Duplicate item text', key: 'teacher.groupSortEditor.errors.duplicateItem' },
]

const GROUPS_MESSAGES: IssueMessage[] = [
  { prefix: `At least ${MIN_GROUP_SORT_GROUPS} groups`, key: 'teacher.groupSortEditor.errors.groupsMin', params: { min: MIN_GROUP_SORT_GROUPS } },
  { prefix: `At most ${MAX_GROUP_SORT_GROUPS} groups`, key: 'teacher.groupSortEditor.errors.groupsMax', params: { max: MAX_GROUP_SORT_GROUPS } },
  { prefix: `At least ${MIN_GROUP_SORT_TOTAL_ITEMS} items`, key: 'teacher.groupSortEditor.errors.totalItemsMin', params: { min: MIN_GROUP_SORT_TOTAL_ITEMS } },
  { prefix: `At most ${MAX_GROUP_SORT_TOTAL_ITEMS} items`, key: 'teacher.groupSortEditor.errors.totalItemsMax', params: { max: MAX_GROUP_SORT_TOTAL_ITEMS } },
  { prefix: `At least ${MIN_GROUP_SORT_ITEMS_PER_GROUP} item`, key: 'teacher.groupSortEditor.errors.itemsPerGroupMin', params: { min: MIN_GROUP_SORT_ITEMS_PER_GROUP } },
  { prefix: `At most ${MAX_GROUP_SORT_ITEMS_PER_GROUP} items`, key: 'teacher.groupSortEditor.errors.itemsPerGroupMax', params: { max: MAX_GROUP_SORT_ITEMS_PER_GROUP } },
]

export function issueText(key: string, error: FieldError, t: Translate): string {
  const table = key === 'groups' || key.endsWith('.items') ? GROUPS_MESSAGES : FIELD_MESSAGES
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.groupSortEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}
