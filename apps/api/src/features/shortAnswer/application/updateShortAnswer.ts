import type { ShortAnswerInput } from '@nataskium/shared/schemas'
import type { ShortAnswerWriteDeps, StoredShortAnswer } from '../types'
import { shortAnswerNotFound, unknownGroup } from './shortAnswerErrors'
import { collectImageIds, discardImages, syncShortAnswerImages } from './shortAnswerImages'

export function makeUpdateShortAnswer(deps: ShortAnswerWriteDeps) {
  return async function updateShortAnswer(teacherId: string, id: string, input: ShortAnswerInput): Promise<StoredShortAnswer> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.shortAnswer.groupExists(input.group))) throw unknownGroup()
    const detached = await deps.transaction(async ({ shortAnswer, images }) => {
      if (!(await shortAnswer.updateOwned(id, teacherId, input))) throw shortAnswerNotFound()
      return syncShortAnswerImages(images, id, teacherId, imageIds)
    })
    await discardImages(deps.imageFiles, detached)

    const updated = await deps.shortAnswer.findOwned(id, teacherId)
    if (updated === null) throw shortAnswerNotFound()
    return updated
  }
}
