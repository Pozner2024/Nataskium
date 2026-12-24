import { TRUE_FALSE_ACTIVITY, type TrueFalseInput, trueFalseInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { TrueFalseRepository } from '../types'

const TRUE_FALSE_STORAGE: ActivityStorage<TrueFalseInput> = {
  type: TRUE_FALSE_ACTIVITY,
  label: 'true/false',
  inputSchema: trueFalseInputSchema,
  contentFromRow: ({ shuffleQuestions, questions }) => ({ shuffleQuestions, items: questions }),
  contentToColumns: ({ shuffleQuestions, items }) => ({ shuffleQuestions, questions: items }),
}

export function makeTrueFalseRepository(prisma: Prisma.TransactionClient): TrueFalseRepository {
  return makeActivityRepository(prisma, TRUE_FALSE_STORAGE)
}
