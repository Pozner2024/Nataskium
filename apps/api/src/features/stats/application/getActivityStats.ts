import {
  ACTIVITY_STATS_BATCH_SIZE,
  isStatsSupportedActivity,
  type ActivityStatItem,
  type ActivityStatsResponse,
} from '@nataskium/shared/schemas'
import { AppError } from '../../../shared/errors'
import type { StatsRepository, StoredItemStat } from '../types'
import { computeStatsContentHash, extractStatItemDescriptors } from './activityStatsContent'

const NOT_FOUND_STATUS = 404
const PERCENT_SCALE = 100

function computeRate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null
  return Math.round((numerator / denominator) * PERCENT_SCALE)
}

export function makeGetActivityStats(deps: { stats: Pick<StatsRepository, 'findOwnedActivity' | 'findPublishedStats'> }) {
  return async function getActivityStats(teacherId: string, id: string): Promise<ActivityStatsResponse> {
    const activity = await deps.stats.findOwnedActivity(id, teacherId)
    if (activity === null) throw new AppError(NOT_FOUND_STATUS, 'Quiz not found')

    const supported = isStatsSupportedActivity(activity.type)
    const activityInfo = { activityId: activity.id, type: activity.type, title: activity.title, supported }
    const empty = { ...activityInfo, completions: 0, averagePercent: null, items: [] }
    if (!supported) return empty

    const stored = await deps.stats.findPublishedStats(activity.id, teacherId)
    const contentHash = computeStatsContentHash(activity.type, activity.questions)
    if (!stored || stored.contentHash !== contentHash || stored.completions < ACTIVITY_STATS_BATCH_SIZE
      || stored.completions % ACTIVITY_STATS_BATCH_SIZE !== 0) return empty

    const descriptors = extractStatItemDescriptors(activity.type, activity.questions)
    const byIndex = new Map<number, StoredItemStat>()
    for (const row of stored.items) byIndex.set(row.itemIndex, row)

    const items: ActivityStatItem[] = descriptors.map((descriptor, index) => {
      const row = byIndex.get(index)
      const attempts = row?.attempts ?? 0
      const correct = row?.correct ?? 0
      const wrong = Math.max(0, attempts - correct)
      return {
        index,
        label: descriptor.label,
        sublabel: descriptor.sublabel,
        ...(descriptor.blockKind !== undefined ? { blockKind: descriptor.blockKind } : {}),
        attempts,
        correct,
        wrong,
        errorRate: computeRate(wrong, attempts),
      }
    })

    return {
      ...activityInfo,
      completions: stored.completions,
      averagePercent: Math.round(Number(stored.percentSum) / stored.completions),
      items,
    }
  }
}
