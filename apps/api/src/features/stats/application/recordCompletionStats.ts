import { isStatsSupportedActivity, type ActivityKind } from '@nataskium/shared/schemas'
import type { StatsRepository } from '../types'
import { computeStatsContentHash } from './activityStatsContent'

const MAX_PERCENT = 100
// Согласовано с CHECK quiz_item_stats_index_check (item_index >= 0 AND item_index < 100)
const MAX_STAT_ITEMS = 100

export type RecordCompletionInput = {
  quizId: string
  type: ActivityKind
  content: unknown
  percent: number
  itemCorrect: readonly boolean[]
}

export type RecordCompletionStats = (input: RecordCompletionInput) => Promise<void>

export function makeRecordCompletionStats(deps: { stats: Pick<StatsRepository, 'recordCompletion'> }): RecordCompletionStats {
  return async function recordCompletionStats(input) {
    if (!isStatsSupportedActivity(input.type) || input.itemCorrect.length === 0 || input.itemCorrect.length > MAX_STAT_ITEMS) {
      return
    }
    if (!Number.isFinite(input.percent)) return
    const clampedPercent = Math.max(0, Math.min(MAX_PERCENT, Math.round(input.percent)))
    const contentHash = computeStatsContentHash(input.type, input.content)
    try {
      await deps.stats.recordCompletion({
        quizId: input.quizId,
        contentHash,
        percent: clampedPercent,
        itemCorrect: input.itemCorrect,
        matchesCurrentContent: (currentType, currentQuestions) =>
          currentType === input.type && computeStatsContentHash(input.type, currentQuestions) === contentHash,
      })
    } catch (error) {
      // Ошибка записи анонимной статистики никогда не должна срывать выдачу результата учащемуся
      console.error('Activity stats recording failed', error instanceof Error ? error.name : 'unknown')
    }
  }
}
