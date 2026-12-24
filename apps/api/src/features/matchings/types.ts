import type { MatchingInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredMatching = Omit<StoredActivity<MatchingInput>, 'createdAt'>
export type MatchingRepository = ActivityRepository<MatchingInput, StoredMatching>
