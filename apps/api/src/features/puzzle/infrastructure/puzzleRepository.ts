import { PUZZLE_ACTIVITY, type PuzzleInput, puzzleInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { PuzzleRepository } from '../types'

const PUZZLE_STORAGE: ActivityStorage<PuzzleInput> = {
  type: PUZZLE_ACTIVITY,
  label: 'puzzle',
  inputSchema: puzzleInputSchema,
  ungraded: true,
  contentFromRow: ({ questions }) => ({ content: questions }),
  contentToColumns: ({ content }) => ({ questions: content }),
}

export function makePuzzleRepository(prisma: Prisma.TransactionClient): PuzzleRepository {
  return makeActivityRepository(prisma, PUZZLE_STORAGE)
}
