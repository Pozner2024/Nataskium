import type { WordSearchInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredWordSearch = StoredActivity<WordSearchInput>
export type WordSearchRepository = ActivityRepository<WordSearchInput>
