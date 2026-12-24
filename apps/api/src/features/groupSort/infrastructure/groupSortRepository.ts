import { GROUP_SORT_ACTIVITY, type GroupSortInput, groupSortInputSchema } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { type ActivityStorage, makeActivityRepository } from '../../../shared/infrastructure'
import type { GroupSortRepository } from '../types'

const GROUP_SORT_STORAGE: ActivityStorage<GroupSortInput> = {
  type: GROUP_SORT_ACTIVITY,
  label: 'group-sort',
  inputSchema: groupSortInputSchema,
  contentFromRow: ({ questions }) => ({ groups: questions }),
  contentToColumns: ({ groups }) => ({ questions: groups }),
}

export function makeGroupSortRepository(prisma: Prisma.TransactionClient): GroupSortRepository {
  return makeActivityRepository(prisma, GROUP_SORT_STORAGE)
}
