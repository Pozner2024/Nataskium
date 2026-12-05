import type { WordSearchRepository } from '../types'
import { wordSearchNotFound } from './wordSearchErrors'

export function makeDeleteWordSearch(deps: { wordSearch: Pick<WordSearchRepository, 'softDeleteOwned'> }) {
  return async function deleteWordSearch(teacherId: string, id: string): Promise<void> {
    const deleted = await deps.wordSearch.softDeleteOwned(id, teacherId)
    if (!deleted) throw wordSearchNotFound()
  }
}
