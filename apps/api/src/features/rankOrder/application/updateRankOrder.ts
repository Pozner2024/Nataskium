import type { RankOrderInput } from '@nataskium/shared/schemas'
import type { RankOrderWriteDeps, StoredRankOrder } from '../types'
import { rankOrderNotFound, unknownGroup } from './rankOrderErrors'
import { collectImageIds, discardImages, syncRankOrderImages } from './rankOrderImages'

export function makeUpdateRankOrder(deps: RankOrderWriteDeps) {
  return async function updateRankOrder(teacherId: string, id: string, input: RankOrderInput): Promise<StoredRankOrder> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.rankOrder.groupExists(input.group))) throw unknownGroup()
    const detached = await deps.transaction(async ({ rankOrder, images }) => {
      if (!(await rankOrder.updateOwned(id, teacherId, input))) throw rankOrderNotFound()
      return syncRankOrderImages(images, id, teacherId, imageIds)
    })
    await discardImages(deps.imageFiles, detached)

    const updated = await deps.rankOrder.findOwned(id, teacherId)
    if (updated === null) throw rankOrderNotFound()
    return updated
  }
}
