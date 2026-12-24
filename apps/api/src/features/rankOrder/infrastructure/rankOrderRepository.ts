import { RANK_ORDER_ACTIVITY, type RankOrderInput, rankOrderContentSchema, rankOrderInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { RankOrderRepository } from '../types'

const RANK_ORDER_STORAGE: ActivityStorage<RankOrderInput> = {
  type: RANK_ORDER_ACTIVITY,
  label: 'rank order',
  inputSchema: rankOrderInputSchema,
  contentFromRow: (row) => {
    const content = rankOrderContentSchema.safeParse(row.questions)
    // Без полей содержимого строка не пройдёт inputSchema: общая ошибка чтения
    return content.success ? content.data : {}
  },
  contentToColumns: ({ prompt, startLabel, endLabel, items }) => ({ questions: { prompt, startLabel, endLabel, items } }),
}

export function makeRankOrderRepository(prisma: Prisma.TransactionClient): RankOrderRepository {
  return makeActivityRepository(prisma, RANK_ORDER_STORAGE)
}
