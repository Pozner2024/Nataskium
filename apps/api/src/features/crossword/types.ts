import type { CrosswordInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredCrossword = StoredActivity<CrosswordInput>
export type CrosswordRepository = ActivityRepository<CrosswordInput>
