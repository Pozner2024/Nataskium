import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { WordSearchRepository } from '../types'

export type CreateWordSearchOptions = CreateActivityOptions
type WordSearchDeps = { wordSearch: WordSearchRepository }

export const wordSearchErrors = activityErrors({ notFound: 'Word search not found', limitReached: 'Activity limit reached' })

export const makeCreateWordSearch = ({ wordSearch, ...generators }: WordSearchDeps & ActivityCodeGenerators) => makeCreateActivity({ repository: wordSearch, errors: wordSearchErrors, ...generators })
export const makeGetWordSearch = (wordSearch: WordSearchRepository) => makeGetActivity({ repository: wordSearch, errors: wordSearchErrors })
export const makeUpdateWordSearch = ({ wordSearch }: WordSearchDeps) => makeUpdateActivity({ repository: wordSearch, errors: wordSearchErrors })
export const makeDeleteWordSearch = ({ wordSearch }: WordSearchDeps) => makeDeleteActivity({ repository: wordSearch, errors: wordSearchErrors })
