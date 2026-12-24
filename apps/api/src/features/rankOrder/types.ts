import type { RankOrderInput } from '@nataskium/shared/schemas'
import type {
  ActivityImageFiles,
  ActivityImageLinks,
  ActivityRepository,
  ActivityTransaction,
  StoredActivity,
} from '../../shared/application'

export type StoredRankOrder = StoredActivity<RankOrderInput>
export type RankOrderRepository = ActivityRepository<RankOrderInput>
export type RankOrderImageLinks = ActivityImageLinks
export type RankOrderImageFiles = ActivityImageFiles
export type RankOrderTransaction = ActivityTransaction<{ rankOrder: RankOrderRepository }>

export type RankOrderWriteDeps = {
  rankOrder: RankOrderRepository
  transaction: RankOrderTransaction
  imageFiles: RankOrderImageFiles | null
}
