import {
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { CrosswordRepository } from '../types'

export type CreateCrosswordOptions = CreateActivityOptions
type CrosswordDeps = { crossword: CrosswordRepository }

export const crosswordErrors = activityErrors({ notFound: 'Crossword not found', limitReached: 'Activity limit reached' })

export const makeCreateCrossword = ({ crossword }: CrosswordDeps) => makeCreateActivity({ repository: crossword, errors: crosswordErrors })
export const makeGetCrossword = (crossword: CrosswordRepository) => makeGetActivity({ repository: crossword, errors: crosswordErrors })
export const makeUpdateCrossword = ({ crossword }: CrosswordDeps) => makeUpdateActivity({ repository: crossword, errors: crosswordErrors })
export const makeDeleteCrossword = ({ crossword }: CrosswordDeps) => makeDeleteActivity({ repository: crossword, errors: crosswordErrors })
