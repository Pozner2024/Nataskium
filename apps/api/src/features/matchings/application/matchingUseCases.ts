import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { MatchingRepository } from '../types'

export type CreateMatchingOptions = CreateActivityOptions
type MatchingDeps = { matchings: MatchingRepository }

export const matchingErrors = activityErrors({ notFound: 'Matching not found', limitReached: 'Activity limit reached' })

export const makeCreateMatching = ({ matchings, ...generators }: MatchingDeps & ActivityCodeGenerators) => makeCreateActivity({ repository: matchings, errors: matchingErrors, ...generators })
export const makeGetMatching = ({ matchings }: MatchingDeps) => makeGetActivity({ repository: matchings, errors: matchingErrors })
export const makeUpdateMatching = ({ matchings }: MatchingDeps) => makeUpdateActivity({ repository: matchings, errors: matchingErrors })
export const makeDeleteMatching = ({ matchings }: MatchingDeps) => makeDeleteActivity({ repository: matchings, errors: matchingErrors })
