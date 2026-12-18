import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { FlipPairsInput } from '@nataskium/shared/schemas'
import type { FlipPairsWriteDeps, StoredFlipPairs } from '../types'
import { flipPairsNotFound, unknownGroup } from './flipPairsErrors'
import { collectImageIds, discardImages, syncFlipPairsImages } from './flipPairsImages'

export function makeUpdateFlipPairs(deps: FlipPairsWriteDeps) {
  return async function updateFlipPairs(teacherId: string, id: string, input: FlipPairsInput, expectedRevision?: Date): Promise<StoredFlipPairs> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.flipPairs.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ flipPairs, images }) => {
      const updated = await requireActivityUpdate(
        await flipPairs.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => flipPairs.findOwned(id, teacherId),
        flipPairsNotFound,
      )
      return { updated, detached: await syncFlipPairsImages(images, id, teacherId, imageIds) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
