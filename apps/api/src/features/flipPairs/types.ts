import type { FlipPairsInput } from '@nataskium/shared/schemas'
import type {
  ActivityImageFiles,
  ActivityImageLinks,
  ActivityRepository,
  ActivityTransaction,
  StoredActivity,
} from '../../shared/application'

export type StoredFlipPairs = StoredActivity<FlipPairsInput>
export type FlipPairsRepository = ActivityRepository<FlipPairsInput>
export type FlipPairsImageLinks = ActivityImageLinks
export type FlipPairsImageFiles = ActivityImageFiles
export type FlipPairsTransaction = ActivityTransaction<{ flipPairs: FlipPairsRepository }>

export type FlipPairsWriteDeps = {
  flipPairs: FlipPairsRepository
  transaction: FlipPairsTransaction
  imageFiles: FlipPairsImageFiles | null
}
