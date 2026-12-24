import type { AnagramInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredAnagram = StoredActivity<AnagramInput>
export type AnagramRepository = ActivityRepository<AnagramInput>
