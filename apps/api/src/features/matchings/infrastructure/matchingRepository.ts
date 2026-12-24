import { MATCHING_ACTIVITY, type MatchingInput, matchingInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { MatchingRepository } from '../types'

const MATCHING_STORAGE: ActivityStorage<MatchingInput> = {
  type: MATCHING_ACTIVITY,
  label: 'matching',
  inputSchema: matchingInputSchema,
  contentFromRow: ({ questions }) => ({ pairs: questions }),
  contentToColumns: ({ pairs }) => ({ questions: pairs }),
}

export function makeMatchingRepository(prisma: Prisma.TransactionClient): MatchingRepository {
  return makeActivityRepository(prisma, MATCHING_STORAGE)
}
