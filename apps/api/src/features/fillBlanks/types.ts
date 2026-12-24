import type { FillBlanksInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredFillBlanks = StoredActivity<FillBlanksInput>
export type FillBlanksRepository = ActivityRepository<FillBlanksInput>
