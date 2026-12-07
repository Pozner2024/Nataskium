import type { ShortAnswerWriteDeps } from '../types'
import { shortAnswerNotFound } from './shortAnswerErrors'
import { discardImages } from './shortAnswerImages'

export function makeDeleteShortAnswer(deps: Omit<ShortAnswerWriteDeps, 'shortAnswer'>) {
  return async function deleteShortAnswer(teacherId: string, id: string): Promise<void> {
    const detached = await deps.transaction(async ({ shortAnswer, images }) => {
      if (!(await shortAnswer.softDeleteOwned(id, teacherId))) throw shortAnswerNotFound()
      return images.detachMissing(id, teacherId, [])
    })
    await discardImages(deps.imageFiles, detached)
  }
}
