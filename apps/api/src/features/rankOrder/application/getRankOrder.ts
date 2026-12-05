import type { RankOrderRepository, StoredRankOrder } from '../types'
import { rankOrderNotFound } from './rankOrderErrors'

export function makeGetRankOrder(rankOrder: Pick<RankOrderRepository, 'findOwned'>) {
  return async function getRankOrder(teacherId: string, id: string): Promise<StoredRankOrder> {
    const found = await rankOrder.findOwned(id, teacherId)
    if (found === null) throw rankOrderNotFound()
    return found
  }
}
