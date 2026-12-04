import type { AnagramInput } from '@nataskium/shared/schemas'
import type { AnagramRepository, StoredAnagram } from '../types'
import { anagramNotFound, unknownGroup } from './anagramErrors'

export function makeUpdateAnagram(deps: { anagram: AnagramRepository }) {
  return async function updateAnagram(teacherId: string, id: string, input: AnagramInput): Promise<StoredAnagram> {
    if (!(await deps.anagram.groupExists(input.group))) throw unknownGroup()
    if (!(await deps.anagram.updateOwned(id, teacherId, input))) throw anagramNotFound()

    const activity = await deps.anagram.findOwned(id, teacherId)
    if (activity === null) throw anagramNotFound()
    return activity
  }
}
