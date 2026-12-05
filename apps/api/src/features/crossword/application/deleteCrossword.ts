import type { CrosswordRepository } from '../types'
import { crosswordNotFound } from './crosswordErrors'

export function makeDeleteCrossword(deps: { crossword: Pick<CrosswordRepository, 'softDeleteOwned'> }) {
  return async function deleteCrossword(teacherId: string, id: string): Promise<void> {
    const deleted = await deps.crossword.softDeleteOwned(id, teacherId)
    if (!deleted) throw crosswordNotFound()
  }
}
