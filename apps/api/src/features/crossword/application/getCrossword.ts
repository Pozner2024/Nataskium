import type { CrosswordRepository, StoredCrossword } from '../types'
import { crosswordNotFound } from './crosswordErrors'

export function makeGetCrossword(crossword: Pick<CrosswordRepository, 'findOwned'>) {
  return async function getCrossword(teacherId: string, id: string): Promise<StoredCrossword> {
    const found = await crossword.findOwned(id, teacherId)
    if (found === null) throw crosswordNotFound()
    return found
  }
}
