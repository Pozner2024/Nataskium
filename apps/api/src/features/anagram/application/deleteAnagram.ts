import type { AnagramRepository } from '../types'
import { anagramNotFound } from './anagramErrors'

export function makeDeleteAnagram(deps: { anagram: AnagramRepository }) {
  return async function deleteAnagram(teacherId: string, id: string): Promise<void> {
    if (!(await deps.anagram.softDeleteOwned(id, teacherId))) throw anagramNotFound()
  }
}
