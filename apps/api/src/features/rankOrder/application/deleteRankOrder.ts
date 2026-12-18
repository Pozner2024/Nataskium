import type { RankOrderWriteDeps } from '../types'
import { rankOrderNotFound } from './rankOrderErrors'

export function makeDeleteRankOrder(deps: Omit<RankOrderWriteDeps, 'rankOrder'>) {
  return async function deleteRankOrder(teacherId: string, id: string): Promise<void> {
    await deps.transaction(async ({ rankOrder }) => {
      if (!(await rankOrder.softDeleteOwned(id, teacherId))) throw rankOrderNotFound()
    })
  }
}
