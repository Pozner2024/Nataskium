import type { StoredWordSearch, WordSearchRepository } from '../types'
import { wordSearchNotFound } from './wordSearchErrors'

export function makeGetWordSearch(wordSearch: Pick<WordSearchRepository, 'findOwned'>) {
  return async function getWordSearch(teacherId: string, id: string): Promise<StoredWordSearch> {
    const found = await wordSearch.findOwned(id, teacherId)
    if (found === null) throw wordSearchNotFound()
    return found
  }
}
