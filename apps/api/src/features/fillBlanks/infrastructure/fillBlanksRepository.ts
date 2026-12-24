import { FILL_BLANKS_ACTIVITY, type FillBlanksInput, fillBlanksContentSchema, fillBlanksInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { FillBlanksRepository } from '../types'

const FILL_BLANKS_STORAGE: ActivityStorage<FillBlanksInput> = {
  type: FILL_BLANKS_ACTIVITY,
  label: 'fill-blanks',
  inputSchema: fillBlanksInputSchema,
  contentFromRow: ({ questions }) => {
    const content = fillBlanksContentSchema.safeParse(questions)
    // Без полей содержимого строка не пройдёт inputSchema: общая ошибка чтения
    return content.success ? { segments: content.data.segments, blanks: content.data.blanks } : {}
  },
  contentToColumns: ({ segments, blanks }) => ({ questions: { segments, blanks } }),
}

export function makeFillBlanksRepository(prisma: Prisma.TransactionClient): FillBlanksRepository {
  return makeActivityRepository(prisma, FILL_BLANKS_STORAGE)
}
