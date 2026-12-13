import type { MissingLettersWriteDeps } from '../types'
import { missingLettersNotFound } from './missingLettersErrors'
import { discardImages } from './missingLettersImages'

export function makeDeleteMissingLetters(deps: Omit<MissingLettersWriteDeps, 'missingLetters'>) {
  return async function deleteMissingLetters(teacherId: string, id: string): Promise<void> {
    const detached = await deps.transaction(async ({ missingLetters, images }) => {
      if (!(await missingLetters.softDeleteOwned(id, teacherId))) throw missingLettersNotFound()
      return images.detachMissing(id, teacherId, [])
    })
    await discardImages(deps.imageFiles, detached)
  }
}
