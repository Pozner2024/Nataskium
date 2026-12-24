import type { MissingLettersInput } from '@nataskium/shared/schemas'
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
import type { MissingLettersRepository, MissingLettersWriteDeps } from '../types'

export type CreateMissingLettersDeps = MissingLettersWriteDeps & ActivityCodeGenerators
export type CreateMissingLettersOptions = CreateActivityOptions

export const missingLettersErrors = activityErrors({ notFound: 'Activity not found', limitReached: 'Quiz limit reached' })

const imageActivity = ({ missingLetters, transaction, imageFiles }: MissingLettersWriteDeps): ImageActivityDeps<MissingLettersInput> => ({
  repository: missingLetters,
  transaction: (work) => transaction((tx) => work({ repository: tx.missingLetters, images: tx.images })),
  imageFiles,
  errors: missingLettersErrors,
  imageIdsOf: (input) =>
    input.content.format === 'words' ? input.content.items.map(({ imageId }) => imageId).filter((id) => id !== null) : [],
  label: 'Missing letters',
})

export const makeCreateMissingLetters = ({ generateShareToken, generateJoinCode, ...deps }: CreateMissingLettersDeps) =>
  makeCreateImageActivity({ ...imageActivity(deps), generateShareToken, generateJoinCode })
export const makeGetMissingLetters = ({ missingLetters }: { missingLetters: MissingLettersRepository }) => makeGetActivity({ repository: missingLetters, errors: missingLettersErrors })
export const makeUpdateMissingLetters = (deps: MissingLettersWriteDeps) => makeUpdateImageActivity(imageActivity(deps))
export const makeDeleteMissingLetters = ({ missingLetters }: { missingLetters: MissingLettersRepository }) => makeDeleteActivity({ repository: missingLetters, errors: missingLettersErrors })
