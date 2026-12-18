export { computeStatsContentHash, extractStatItemDescriptors } from './application/activityStatsContent'
export { makeGetActivityStats } from './application/getActivityStats'
export {
  makeRecordCompletionStats,
  type RecordCompletionInput,
  type RecordCompletionStats,
} from './application/recordCompletionStats'
export { makeResetActivityStats } from './application/resetActivityStats'
export { makeStatsRepository } from './infrastructure/statsRepository'
export type {
  CompletionStatsRecord,
  OwnedActivityForStats,
  StatItemDescriptor,
  StatsRepository,
  PublishedActivityStats,
  StoredItemStat,
} from './types'
