import type { MissingLettersInput } from '@nataskium/shared/schemas'
import type { MissingLettersWriteDeps, StoredMissingLetters } from '../types'
import { missingLettersNotFound, unknownGroup } from './missingLettersErrors'
import { collectImageIds, discardImages, syncMissingLettersImages } from './missingLettersImages'

export function makeUpdateMissingLetters(deps: MissingLettersWriteDeps) {
  return async function updateMissingLetters(
    teacherId: string,
    id: string,
    input: MissingLettersInput,
  ): Promise<StoredMissingLetters> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.missingLetters.groupExists(input.group))) throw unknownGroup()
    const detached = await deps.transaction(async ({ missingLetters, images }) => {
      if (!(await missingLetters.updateOwned(id, teacherId, input))) throw missingLettersNotFound()
      return syncMissingLettersImages(images, id, teacherId, imageIds)
    })
    await discardImages(deps.imageFiles, detached)

    const updated = await deps.missingLetters.findOwned(id, teacherId)
    if (updated === null) throw missingLettersNotFound()
    return updated
  }
}
