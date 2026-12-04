import type { FlipPairsInput } from '@nataskium/shared/schemas'
import type { FlipPairsWriteDeps, StoredFlipPairs } from '../types'
import { flipPairsNotFound, unknownGroup } from './flipPairsErrors'
import { collectImageIds, discardImages, syncFlipPairsImages } from './flipPairsImages'

export function makeUpdateFlipPairs(deps: FlipPairsWriteDeps) {
  return async function updateFlipPairs(teacherId: string, id: string, input: FlipPairsInput): Promise<StoredFlipPairs> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.flipPairs.groupExists(input.group))) throw unknownGroup()
    const detached = await deps.transaction(async ({ flipPairs, images }) => {
      if (!(await flipPairs.updateOwned(id, teacherId, input))) throw flipPairsNotFound()
      return syncFlipPairsImages(images, id, teacherId, imageIds)
    })
    await discardImages(deps.imageFiles, detached)

    const updated = await deps.flipPairs.findOwned(id, teacherId)
    if (updated === null) throw flipPairsNotFound()
    return updated
  }
}
