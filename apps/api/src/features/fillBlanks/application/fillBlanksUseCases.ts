import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { FillBlanksRepository } from '../types'

export type CreateFillBlanksOptions = CreateActivityOptions
type FillBlanksDeps = { fillBlanks: FillBlanksRepository }

export const fillBlanksErrors = activityErrors({ notFound: 'Fill in the blanks activity not found', limitReached: 'Activity limit reached' })

export const makeCreateFillBlanks = ({ fillBlanks, ...generators }: FillBlanksDeps & ActivityCodeGenerators) => makeCreateActivity({ repository: fillBlanks, errors: fillBlanksErrors, ...generators })
export const makeGetFillBlanks = ({ fillBlanks }: FillBlanksDeps) => makeGetActivity({ repository: fillBlanks, errors: fillBlanksErrors })
export const makeUpdateFillBlanks = ({ fillBlanks }: FillBlanksDeps) => makeUpdateActivity({ repository: fillBlanks, errors: fillBlanksErrors })
export const makeDeleteFillBlanks = ({ fillBlanks }: FillBlanksDeps) => makeDeleteActivity({ repository: fillBlanks, errors: fillBlanksErrors })
