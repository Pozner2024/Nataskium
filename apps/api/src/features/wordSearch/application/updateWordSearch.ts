import type { WordSearchInput } from '@nataskium/shared/schemas'
import type { StoredWordSearch, WordSearchRepository } from '../types'
import { unknownGroup, wordSearchNotFound } from './wordSearchErrors'

export function makeUpdateWordSearch(deps: { wordSearch: WordSearchRepository }) {
  return async function updateWordSearch(
    teacherId: string,
    id: string,
    input: WordSearchInput,
  ): Promise<StoredWordSearch> {
    if (!(await deps.wordSearch.groupExists(input.group))) {
      throw unknownGroup()
    }
    const updated = await deps.wordSearch.updateOwned(id, teacherId, input)
    if (!updated) throw wordSearchNotFound()
    const fresh = await deps.wordSearch.findOwned(id, teacherId)
    if (fresh === null) throw wordSearchNotFound()
    return fresh
  }
}
