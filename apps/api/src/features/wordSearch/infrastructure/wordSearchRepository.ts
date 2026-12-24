import { WORD_SEARCH_ACTIVITY, type WordSearchInput, wordSearchInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { WordSearchRepository } from '../types'

const WORD_SEARCH_STORAGE: ActivityStorage<WordSearchInput> = {
  type: WORD_SEARCH_ACTIVITY,
  label: 'word search',
  inputSchema: wordSearchInputSchema,
  contentFromRow: ({ questions }) => ({ content: questions }),
  contentToColumns: ({ content }) => ({ questions: content }),
}

export function makeWordSearchRepository(prisma: Prisma.TransactionClient): WordSearchRepository {
  return makeActivityRepository(prisma, WORD_SEARCH_STORAGE)
}
