import type { TrueFalseInput } from '@nataskium/shared/schemas'
import type { ActivityRepository, StoredActivity } from '../../shared/application'

export type StoredTrueFalse = Omit<StoredActivity<TrueFalseInput>, 'createdAt'>
export type TrueFalseRepository = ActivityRepository<TrueFalseInput, StoredTrueFalse>
