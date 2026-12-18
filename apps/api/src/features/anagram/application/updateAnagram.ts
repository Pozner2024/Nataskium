import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { AnagramInput } from '@nataskium/shared/schemas'
import type { AnagramRepository, StoredAnagram } from '../types'
import { anagramNotFound, unknownGroup } from './anagramErrors'

export function makeUpdateAnagram(deps: { anagram: AnagramRepository }) {
  return async function updateAnagram(teacherId: string, id: string, input: AnagramInput, expectedRevision?: Date): Promise<StoredAnagram> {
    if (!(await deps.anagram.groupExists(input.group))) throw unknownGroup()
    return requireActivityUpdate(
      await deps.anagram.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.anagram.findOwned(id, teacherId),
      anagramNotFound,
    )
  }
}
