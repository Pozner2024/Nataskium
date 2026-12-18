import type { MissingLettersWriteDeps } from '../types'
import { missingLettersNotFound } from './missingLettersErrors'

export function makeDeleteMissingLetters(deps: Omit<MissingLettersWriteDeps, 'missingLetters'>) {
  return async function deleteMissingLetters(teacherId: string, id: string): Promise<void> {
    await deps.transaction(async ({ missingLetters }) => {
      if (!(await missingLetters.softDeleteOwned(id, teacherId))) throw missingLettersNotFound()
    })
  }
}
