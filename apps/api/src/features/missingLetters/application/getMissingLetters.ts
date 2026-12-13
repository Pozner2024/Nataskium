import type { MissingLettersRepository, StoredMissingLetters } from '../types'
import { missingLettersNotFound } from './missingLettersErrors'

export function makeGetMissingLetters(deps: { missingLetters: MissingLettersRepository }) {
  return async function getMissingLetters(teacherId: string, id: string): Promise<StoredMissingLetters> {
    const activity = await deps.missingLetters.findOwned(id, teacherId)
    if (activity === null) throw missingLettersNotFound()
    return activity
  }
}
