import {
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { AnagramRepository } from '../types'

export type CreateAnagramOptions = CreateActivityOptions
type AnagramDeps = { anagram: AnagramRepository }

export const anagramErrors = activityErrors({ notFound: 'Anagram activity not found', limitReached: 'Activity limit reached' })

export const makeCreateAnagram = ({ anagram }: AnagramDeps) => makeCreateActivity({ repository: anagram, errors: anagramErrors })
export const makeGetAnagram = ({ anagram }: AnagramDeps) => makeGetActivity({ repository: anagram, errors: anagramErrors })
export const makeUpdateAnagram = ({ anagram }: AnagramDeps) => makeUpdateActivity({ repository: anagram, errors: anagramErrors })
export const makeDeleteAnagram = ({ anagram }: AnagramDeps) => makeDeleteActivity({ repository: anagram, errors: anagramErrors })
