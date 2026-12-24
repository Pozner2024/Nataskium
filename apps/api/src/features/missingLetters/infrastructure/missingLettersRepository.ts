import { MISSING_LETTERS_ACTIVITY, type MissingLettersInput, missingLettersContentSchema, missingLettersInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { MissingLettersRepository } from '../types'

// Текст с пропусками один: перемешивать нечего
const canShuffle = (content: MissingLettersInput['content']) => content.format === 'words'

const MISSING_LETTERS_STORAGE: ActivityStorage<MissingLettersInput> = {
  type: MISSING_LETTERS_ACTIVITY,
  label: 'missing letters',
  inputSchema: missingLettersInputSchema,
  contentFromRow: (row) => {
    const content = missingLettersContentSchema.safeParse(row.questions)
    // Без полей содержимого строка не пройдёт inputSchema: общая ошибка чтения
    return content.success ? { shuffleQuestions: canShuffle(content.data) && row.shuffleQuestions, content: content.data } : {}
  },
  contentToColumns: ({ shuffleQuestions, content }) => ({ shuffleQuestions: canShuffle(content) && shuffleQuestions, questions: content }),
}

export function makeMissingLettersRepository(prisma: Prisma.TransactionClient): MissingLettersRepository {
  return makeActivityRepository(prisma, MISSING_LETTERS_STORAGE)
}
