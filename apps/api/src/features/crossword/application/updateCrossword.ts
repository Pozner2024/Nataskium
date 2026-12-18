import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { CrosswordInput } from '@nataskium/shared/schemas'
import type { CrosswordRepository, StoredCrossword } from '../types'
import { crosswordNotFound, unknownGroup } from './crosswordErrors'

export function makeUpdateCrossword(deps: { crossword: CrosswordRepository }) {
  return async function updateCrossword(teacherId: string, id: string, input: CrosswordInput, expectedRevision?: Date): Promise<StoredCrossword> {
    if (!(await deps.crossword.groupExists(input.group))) {
      throw unknownGroup()
    }
    return requireActivityUpdate(
      await deps.crossword.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.crossword.findOwned(id, teacherId),
      crosswordNotFound,
    )
  }
}
