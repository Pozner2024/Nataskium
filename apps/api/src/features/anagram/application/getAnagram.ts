import type { AnagramRepository, StoredAnagram } from '../types'
import { anagramNotFound } from './anagramErrors'

export function makeGetAnagram(deps: { anagram: AnagramRepository }) {
  return async function getAnagram(teacherId: string, id: string): Promise<StoredAnagram> {
    const activity = await deps.anagram.findOwned(id, teacherId)
    if (activity === null) throw anagramNotFound()
    return activity
  }
}
