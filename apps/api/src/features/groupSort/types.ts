import type { GroupSortInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredGroupSort = StoredActivity<GroupSortInput>
export type GroupSortRepository = ActivityRepository<GroupSortInput>
