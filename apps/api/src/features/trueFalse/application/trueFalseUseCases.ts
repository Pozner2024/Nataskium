import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  activityErrors,
  makeCreateActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateActivity,
} from '../../../shared/application'
import type { TrueFalseRepository } from '../types'

export type CreateTrueFalseOptions = CreateActivityOptions
type TrueFalseDeps = { trueFalse: TrueFalseRepository }

export const trueFalseErrors = activityErrors({ notFound: 'True/false activity not found', limitReached: 'Activity limit reached' })

export const makeCreateTrueFalse = ({ trueFalse, ...generators }: TrueFalseDeps & ActivityCodeGenerators) => makeCreateActivity({ repository: trueFalse, errors: trueFalseErrors, ...generators })
export const makeGetTrueFalse = ({ trueFalse }: TrueFalseDeps) => makeGetActivity({ repository: trueFalse, errors: trueFalseErrors })
export const makeUpdateTrueFalse = ({ trueFalse }: TrueFalseDeps) => makeUpdateActivity({ repository: trueFalse, errors: trueFalseErrors })
export const makeDeleteTrueFalse = ({ trueFalse }: TrueFalseDeps) => makeDeleteActivity({ repository: trueFalse, errors: trueFalseErrors })
