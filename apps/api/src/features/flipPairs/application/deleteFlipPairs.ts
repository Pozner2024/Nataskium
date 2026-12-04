import type { FlipPairsWriteDeps } from '../types'
import { flipPairsNotFound } from './flipPairsErrors'
import { discardImages } from './flipPairsImages'

export function makeDeleteFlipPairs(deps: Omit<FlipPairsWriteDeps, 'flipPairs'>) {
  return async function deleteFlipPairs(teacherId: string, id: string): Promise<void> {
    const detached = await deps.transaction(async ({ flipPairs, images }) => {
      if (!(await flipPairs.softDeleteOwned(id, teacherId))) throw flipPairsNotFound()
      return images.detachMissing(id, teacherId, [])
    })
    await discardImages(deps.imageFiles, detached)
  }
}
