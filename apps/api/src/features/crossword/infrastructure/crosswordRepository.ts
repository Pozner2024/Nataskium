import { CROSSWORD_ACTIVITY, type CrosswordInput, crosswordInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { CrosswordRepository } from '../types'

const CROSSWORD_STORAGE: ActivityStorage<CrosswordInput> = {
  type: CROSSWORD_ACTIVITY,
  label: 'crossword',
  inputSchema: crosswordInputSchema,
  contentFromRow: ({ questions }) => ({ content: questions }),
  contentToColumns: ({ content }) => ({ questions: content }),
}

export function makeCrosswordRepository(prisma: Prisma.TransactionClient): CrosswordRepository {
  return makeActivityRepository(prisma, CROSSWORD_STORAGE)
}
