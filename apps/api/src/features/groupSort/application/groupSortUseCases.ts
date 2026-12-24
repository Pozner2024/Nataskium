import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { GroupSortRepository } from '../types'

export type CreateGroupSortOptions = CreateActivityOptions
type GroupSortDeps = { groupSort: GroupSortRepository }

export const groupSortErrors = activityErrors({ notFound: 'Group sort activity not found', limitReached: 'Activity limit reached' })

export const makeCreateGroupSort = ({ groupSort, ...generators }: GroupSortDeps & ActivityCodeGenerators) => makeCreateActivity({ repository: groupSort, errors: groupSortErrors, ...generators })
export const makeGetGroupSort = ({ groupSort }: GroupSortDeps) => makeGetActivity({ repository: groupSort, errors: groupSortErrors })
export const makeUpdateGroupSort = ({ groupSort }: GroupSortDeps) => makeUpdateActivity({ repository: groupSort, errors: groupSortErrors })
export const makeDeleteGroupSort = ({ groupSort }: GroupSortDeps) => makeDeleteActivity({ repository: groupSort, errors: groupSortErrors })
