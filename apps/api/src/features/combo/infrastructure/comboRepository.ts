import { COMBO_ACTIVITY, type ComboInput, comboInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { ComboRepository } from '../types'

const COMBO_STORAGE: ActivityStorage<ComboInput> = {
  type: COMBO_ACTIVITY,
  label: 'combo',
  inputSchema: comboInputSchema,
  contentFromRow: ({ shuffleQuestions, questions }) => ({ shuffleQuestions, blocks: questions }),
  contentToColumns: ({ shuffleQuestions, blocks }) => ({ shuffleQuestions, questions: blocks }),
}

export function makeComboRepository(prisma: Prisma.TransactionClient): ComboRepository {
  return makeActivityRepository(prisma, COMBO_STORAGE)
}
