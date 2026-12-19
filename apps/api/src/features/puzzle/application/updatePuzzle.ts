import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { PuzzleInput } from '@nataskium/shared/schemas'
import type { PuzzleWriteDeps, StoredPuzzle } from '../types'
import { imageStorageUnavailable, puzzleNotFound, unknownGroup } from './puzzleErrors'
import { discardImages, syncPuzzleImage } from './puzzleImages'

export function makeUpdatePuzzle(deps: PuzzleWriteDeps) {
  return async function updatePuzzle(teacherId: string, id: string, input: PuzzleInput, expectedRevision?: Date): Promise<StoredPuzzle> {
    if (deps.imageFiles === null) throw imageStorageUnavailable()
    if (!(await deps.puzzle.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ puzzle, images }) => {
      const updated = await requireActivityUpdate(
        await puzzle.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => puzzle.findOwned(id, teacherId),
        puzzleNotFound,
      )
      return { updated, detached: await syncPuzzleImage(images, id, teacherId, input.content.imageId) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
