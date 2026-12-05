import type { CrosswordInput } from '@nataskium/shared/schemas'
import type { CrosswordRepository, StoredCrossword } from '../types'
import { crosswordNotFound, unknownGroup } from './crosswordErrors'

export function makeUpdateCrossword(deps: { crossword: CrosswordRepository }) {
  return async function updateCrossword(teacherId: string, id: string, input: CrosswordInput): Promise<StoredCrossword> {
    if (!(await deps.crossword.groupExists(input.group))) {
      throw unknownGroup()
    }
    const updated = await deps.crossword.updateOwned(id, teacherId, input)
    if (!updated) throw crosswordNotFound()
    const fresh = await deps.crossword.findOwned(id, teacherId)
    if (fresh === null) throw crosswordNotFound()
    return fresh
  }
}
