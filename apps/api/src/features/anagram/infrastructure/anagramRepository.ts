import { ANAGRAM_ACTIVITY, type AnagramInput, anagramInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { AnagramRepository } from '../types'

const ANAGRAM_STORAGE: ActivityStorage<AnagramInput> = {
  type: ANAGRAM_ACTIVITY,
  label: 'anagram',
  inputSchema: anagramInputSchema,
  contentFromRow: ({ shuffleQuestions, questions }) => ({ shuffleQuestions, items: questions }),
  contentToColumns: ({ shuffleQuestions, items }) => ({ shuffleQuestions, questions: items }),
}

export function makeAnagramRepository(prisma: Prisma.TransactionClient): AnagramRepository {
  return makeActivityRepository(prisma, ANAGRAM_STORAGE)
}
