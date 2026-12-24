import type { ShortAnswerInput } from '@nataskium/shared/schemas'
import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  type ImageActivityDeps,
  activityErrors,
  makeCreateImageActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateImageActivity,
} from '../../../shared/application'
import type { ShortAnswerRepository, ShortAnswerWriteDeps } from '../types'

export type CreateShortAnswerDeps = ShortAnswerWriteDeps & ActivityCodeGenerators
export type CreateShortAnswerOptions = CreateActivityOptions

export const shortAnswerErrors = activityErrors({ notFound: 'Activity not found', limitReached: 'Quiz limit reached' })

const imageActivity = ({ shortAnswer, transaction, imageFiles }: ShortAnswerWriteDeps): ImageActivityDeps<ShortAnswerInput> => ({
  repository: shortAnswer,
  transaction: (work) => transaction((tx) => work({ repository: tx.shortAnswer, images: tx.images })),
  imageFiles,
  errors: shortAnswerErrors,
  imageIdsOf: (input) => input.questions.map(({ imageId }) => imageId).filter((id) => id !== null),
  label: 'Short answer',
})

export const makeCreateShortAnswer = ({ generateShareToken, generateJoinCode, ...deps }: CreateShortAnswerDeps) =>
  makeCreateImageActivity({ ...imageActivity(deps), generateShareToken, generateJoinCode })
export const makeGetShortAnswer = ({ shortAnswer }: { shortAnswer: ShortAnswerRepository }) => makeGetActivity({ repository: shortAnswer, errors: shortAnswerErrors })
export const makeUpdateShortAnswer = (deps: ShortAnswerWriteDeps) => makeUpdateImageActivity(imageActivity(deps))
export const makeDeleteShortAnswer = ({ shortAnswer }: { shortAnswer: ShortAnswerRepository }) => makeDeleteActivity({ repository: shortAnswer, errors: shortAnswerErrors })
