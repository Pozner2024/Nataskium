import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { WordSearchInput } from '@nataskium/shared/schemas'
import type { StoredWordSearch, WordSearchRepository } from '../types'
import { unknownGroup, wordSearchNotFound } from './wordSearchErrors'

export function makeUpdateWordSearch(deps: { wordSearch: WordSearchRepository }) {
  return async function updateWordSearch(
    teacherId: string,
    id: string,
    input: WordSearchInput,
    expectedRevision?: Date,
  ): Promise<StoredWordSearch> {
    if (!(await deps.wordSearch.groupExists(input.group))) {
      throw unknownGroup()
    }
    return requireActivityUpdate(
      await deps.wordSearch.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.wordSearch.findOwned(id, teacherId),
      wordSearchNotFound,
    )
  }
}
