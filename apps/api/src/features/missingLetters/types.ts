import type { MissingLettersInput } from '@nataskium/shared/schemas'
import type {
  ActivityImageFiles,
  ActivityImageLinks,
  ActivityRepository,
  ActivityTransaction,
  StoredActivity,
} from '../../shared/application'

export type StoredMissingLetters = StoredActivity<MissingLettersInput>
export type MissingLettersRepository = ActivityRepository<MissingLettersInput>
export type MissingLettersImageLinks = ActivityImageLinks
export type MissingLettersImageFiles = ActivityImageFiles
export type MissingLettersTransaction = ActivityTransaction<{ missingLetters: MissingLettersRepository }>

export type MissingLettersWriteDeps = {
  missingLetters: MissingLettersRepository
  transaction: MissingLettersTransaction
  imageFiles: MissingLettersImageFiles | null
}
