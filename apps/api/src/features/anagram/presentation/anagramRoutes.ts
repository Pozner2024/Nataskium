import { type AnagramInput, type AnagramResponse, anagramInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseBase, makeActivityRouter } from '../../../shared/presentation'
import { anagramErrors } from '../application/anagramUseCases'
import type { StoredAnagram } from '../types'

export const ANAGRAM_ROUTES_BASE_PATH = '/api/anagram'

export type AnagramRouterDeps = ActivityRouterAccess & {
  getAnagram: (teacherId: string, id: string) => Promise<StoredAnagram>
  createAnagram: (teacherId: string, input: AnagramInput) => Promise<StoredAnagram>
  updateAnagram: (teacherId: string, id: string, input: AnagramInput, expectedRevision?: Date) => Promise<StoredAnagram>
  deleteAnagram: (teacherId: string, id: string) => Promise<void>
}

function toAnagramResponse(activity: StoredAnagram): AnagramResponse {
  return {
    ...activityResponseBase(activity),
    shuffleQuestions: activity.shuffleQuestions,
    items: activity.items.map(({ word, hint }) => ({ word, hint })),
  }
}

export function makeAnagramRouter({ getAnagram, createAnagram, updateAnagram, deleteAnagram, ...access }: AnagramRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getAnagram,
    create: createAnagram,
    update: updateAnagram,
    remove: deleteAnagram,
    inputSchema: anagramInputSchema,
    notFound: anagramErrors.notFound,
    toResponse: toAnagramResponse,
  })
}
