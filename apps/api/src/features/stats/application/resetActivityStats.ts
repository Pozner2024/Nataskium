import { AppError } from '../../../shared/errors'
import type { StatsRepository } from '../types'

const NOT_FOUND_STATUS = 404

export function makeResetActivityStats(deps: { stats: Pick<StatsRepository, 'findOwnedActivity' | 'deleteStats'> }) {
  return async function resetActivityStats(teacherId: string, id: string): Promise<void> {
    const activity = await deps.stats.findOwnedActivity(id, teacherId)
    if (activity === null) throw new AppError(NOT_FOUND_STATUS, 'Quiz not found')
    await deps.stats.deleteStats(activity.id, teacherId)
  }
}
