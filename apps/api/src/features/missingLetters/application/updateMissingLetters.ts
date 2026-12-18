import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { MissingLettersInput } from '@nataskium/shared/schemas'
import type { MissingLettersWriteDeps, StoredMissingLetters } from '../types'
import { missingLettersNotFound, unknownGroup } from './missingLettersErrors'
import { collectImageIds, discardImages, syncMissingLettersImages } from './missingLettersImages'

export function makeUpdateMissingLetters(deps: MissingLettersWriteDeps) {
  return async function updateMissingLetters(
    teacherId: string,
    id: string,
    input: MissingLettersInput,
    expectedRevision?: Date,
  ): Promise<StoredMissingLetters> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.missingLetters.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ missingLetters, images }) => {
      const updated = await requireActivityUpdate(
        await missingLetters.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => missingLetters.findOwned(id, teacherId),
        missingLettersNotFound,
      )
      return { updated, detached: await syncMissingLettersImages(images, id, teacherId, imageIds) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
