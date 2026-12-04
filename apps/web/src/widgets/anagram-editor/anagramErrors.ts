import { ANAGRAM_WORD_MIN_LENGTH, MAX_ANAGRAM_ITEMS, MIN_ANAGRAM_ITEMS } from '@nataskium/shared/schemas'
import type { Translate } from '@/features/auth'
import type { FieldError } from './store'

type IssueMessage = { prefix: string; key: string; params?: Record<string, unknown> }

const FIELD_MESSAGES: IssueMessage[] = [
  { prefix: 'Invalid group', key: 'teacher.anagramEditor.errors.groupRequired' },
  { prefix: 'Text is required', key: 'teacher.anagramEditor.errors.required' },
  { prefix: 'Word must not contain spaces', key: 'teacher.anagramEditor.errors.noSpaces' },
  { prefix: 'Word must be at least', key: 'teacher.anagramEditor.errors.wordMin', params: { min: ANAGRAM_WORD_MIN_LENGTH } },
  { prefix: 'Word must have at least 2 different characters', key: 'teacher.anagramEditor.errors.distinctChars' },
  { prefix: 'Text must be at most', key: 'teacher.anagramEditor.errors.tooLong' },
  { prefix: 'Text contains invalid characters', key: 'teacher.anagramEditor.errors.invalidChars' },
  { prefix: 'Duplicate word', key: 'teacher.anagramEditor.errors.duplicateWord' },
]

const ITEMS_MESSAGES: IssueMessage[] = [
  { prefix: 'At least', key: 'teacher.anagramEditor.errors.itemsMin', params: { min: MIN_ANAGRAM_ITEMS } },
  { prefix: 'At most', key: 'teacher.anagramEditor.errors.itemsMax', params: { max: MAX_ANAGRAM_ITEMS } },
]

export function issueText(key: string, error: FieldError, t: Translate): string {
  const table = key === 'items' ? ITEMS_MESSAGES : FIELD_MESSAGES
  const match = table.find((item) => error.message.startsWith(item.prefix))
  if (!match) return t('teacher.anagramEditor.errors.invalid')
  const max = /at most (\d+) characters/.exec(error.message)?.[1]
  return t(match.key, { ...match.params, ...(max ? { max: Number(max) } : {}) })
}
