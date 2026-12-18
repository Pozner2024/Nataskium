import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { RankOrderInput } from '@nataskium/shared/schemas'
import type { RankOrderWriteDeps, StoredRankOrder } from '../types'
import { rankOrderNotFound, unknownGroup } from './rankOrderErrors'
import { collectImageIds, discardImages, syncRankOrderImages } from './rankOrderImages'

export function makeUpdateRankOrder(deps: RankOrderWriteDeps) {
  return async function updateRankOrder(teacherId: string, id: string, input: RankOrderInput, expectedRevision?: Date): Promise<StoredRankOrder> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.rankOrder.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ rankOrder, images }) => {
      const updated = await requireActivityUpdate(
        await rankOrder.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => rankOrder.findOwned(id, teacherId),
        rankOrderNotFound,
      )
      return { updated, detached: await syncRankOrderImages(images, id, teacherId, imageIds) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
