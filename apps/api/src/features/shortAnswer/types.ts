import type { ShortAnswerInput } from '@nataskium/shared/schemas'
import type {
  ActivityImageFiles,
  ActivityImageLinks,
  ActivityRepository,
  ActivityTransaction,
  StoredActivity,
} from '../../shared/application'

export type StoredShortAnswer = StoredActivity<ShortAnswerInput>
export type ShortAnswerRepository = ActivityRepository<ShortAnswerInput>
export type ShortAnswerImageLinks = ActivityImageLinks
export type ShortAnswerImageFiles = ActivityImageFiles
export type ShortAnswerTransaction = ActivityTransaction<{ shortAnswer: ShortAnswerRepository }>

export type ShortAnswerWriteDeps = {
  shortAnswer: ShortAnswerRepository
  transaction: ShortAnswerTransaction
  imageFiles: ShortAnswerImageFiles | null
}
