import type { RankOrderWriteDeps } from '../types'
import { rankOrderNotFound } from './rankOrderErrors'
import { discardImages } from './rankOrderImages'

export function makeDeleteRankOrder(deps: Omit<RankOrderWriteDeps, 'rankOrder'>) {
  return async function deleteRankOrder(teacherId: string, id: string): Promise<void> {
    const detached = await deps.transaction(async ({ rankOrder, images }) => {
      if (!(await rankOrder.softDeleteOwned(id, teacherId))) throw rankOrderNotFound()
      return images.detachMissing(id, teacherId, [])
    })
    await discardImages(deps.imageFiles, detached)
  }
}
