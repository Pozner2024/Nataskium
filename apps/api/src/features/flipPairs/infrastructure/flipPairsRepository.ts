import { FLIP_PAIRS_ACTIVITY, type FlipPairsInput, flipPairsInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { FlipPairsRepository } from '../types'

const FLIP_PAIRS_STORAGE: ActivityStorage<FlipPairsInput> = {
  type: FLIP_PAIRS_ACTIVITY,
  label: 'flip pairs',
  inputSchema: flipPairsInputSchema,
  ungraded: true,
  contentFromRow: ({ questions }) => ({ cards: questions }),
  contentToColumns: ({ cards }) => ({ questions: cards }),
}

export function makeFlipPairsRepository(prisma: Prisma.TransactionClient): FlipPairsRepository {
  return makeActivityRepository(prisma, FLIP_PAIRS_STORAGE)
}
