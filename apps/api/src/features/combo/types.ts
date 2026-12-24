import type { ComboInput } from '@nataskium/shared/schemas'
import type {
  ActivityImageFiles,
  ActivityImageLinks,
  ActivityRepository,
  ActivityTransaction,
  StoredActivity,
} from '../../shared/application'

export type StoredCombo = StoredActivity<ComboInput>
export type ComboRepository = ActivityRepository<ComboInput>
export type ComboImageLinks = ActivityImageLinks
export type ComboImageFiles = ActivityImageFiles
export type ComboTransaction = ActivityTransaction<{ combo: ComboRepository }>

export type ComboWriteDeps = {
  combo: ComboRepository
  transaction: ComboTransaction
  imageFiles: ComboImageFiles | null
}
