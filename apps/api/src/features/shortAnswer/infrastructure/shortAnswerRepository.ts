import { SHORT_ANSWER_ACTIVITY, type ShortAnswerInput, shortAnswerInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { ShortAnswerRepository } from '../types'

const SHORT_ANSWER_STORAGE: ActivityStorage<ShortAnswerInput> = {
  type: SHORT_ANSWER_ACTIVITY,
  label: 'short answer',
  inputSchema: shortAnswerInputSchema,
  contentFromRow: ({ shuffleQuestions, questions }) => ({ shuffleQuestions, questions }),
  contentToColumns: ({ shuffleQuestions, questions }) => ({ shuffleQuestions, questions }),
}

export function makeShortAnswerRepository(prisma: Prisma.TransactionClient): ShortAnswerRepository {
  return makeActivityRepository(prisma, SHORT_ANSWER_STORAGE)
}
