import type { PuzzleInput } from '@nataskium/shared/schemas'
import type {
  ActivityImageFiles,
  ActivityImageLinks,
  ActivityRepository,
  ActivityTransaction,
  StoredActivity,
} from '../../shared/application'

export type StoredPuzzle = StoredActivity<PuzzleInput>
export type PuzzleRepository = ActivityRepository<PuzzleInput>
export type PuzzleImageLinks = ActivityImageLinks
export type PuzzleImageFiles = ActivityImageFiles
export type PuzzleTransaction = ActivityTransaction<{ puzzle: PuzzleRepository }>

export type PuzzleWriteDeps = {
  puzzle: PuzzleRepository
  transaction: PuzzleTransaction
  imageFiles: PuzzleImageFiles | null
}
