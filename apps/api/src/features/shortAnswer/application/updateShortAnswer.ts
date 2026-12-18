import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { ShortAnswerInput } from '@nataskium/shared/schemas'
import type { ShortAnswerWriteDeps, StoredShortAnswer } from '../types'
import { shortAnswerNotFound, unknownGroup } from './shortAnswerErrors'
import { collectImageIds, discardImages, syncShortAnswerImages } from './shortAnswerImages'

export function makeUpdateShortAnswer(deps: ShortAnswerWriteDeps) {
  return async function updateShortAnswer(teacherId: string, id: string, input: ShortAnswerInput, expectedRevision?: Date): Promise<StoredShortAnswer> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.shortAnswer.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ shortAnswer, images }) => {
      const updated = await requireActivityUpdate(
        await shortAnswer.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => shortAnswer.findOwned(id, teacherId),
        shortAnswerNotFound,
      )
      return { updated, detached: await syncShortAnswerImages(images, id, teacherId, imageIds) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
