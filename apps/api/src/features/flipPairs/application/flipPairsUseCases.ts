import type { FlipPairsInput } from '@nataskium/shared/schemas'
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
import type { FlipPairsRepository, FlipPairsWriteDeps } from '../types'

export type CreateFlipPairsDeps = FlipPairsWriteDeps & ActivityCodeGenerators
export type CreateFlipPairsOptions = CreateActivityOptions

export const flipPairsErrors = activityErrors({ notFound: 'Activity not found', limitReached: 'Quiz limit reached' })

const imageActivity = ({ flipPairs, transaction, imageFiles }: FlipPairsWriteDeps): ImageActivityDeps<FlipPairsInput> => ({
  repository: flipPairs,
  transaction: (work) => transaction((tx) => work({ repository: tx.flipPairs, images: tx.images })),
  imageFiles,
  errors: flipPairsErrors,
  imageIdsOf: (input) => input.cards.map(({ imageId }) => imageId).filter((id) => id !== null),
  label: 'Flip pairs',
})

export const makeCreateFlipPairs = ({ generateShareToken, generateJoinCode, ...deps }: CreateFlipPairsDeps) =>
  makeCreateImageActivity({ ...imageActivity(deps), generateShareToken, generateJoinCode })
export const makeGetFlipPairs = (flipPairs: FlipPairsRepository) => makeGetActivity({ repository: flipPairs, errors: flipPairsErrors })
export const makeUpdateFlipPairs = (deps: FlipPairsWriteDeps) => makeUpdateImageActivity(imageActivity(deps))
export const makeDeleteFlipPairs = ({ flipPairs }: { flipPairs: FlipPairsRepository }) => makeDeleteActivity({ repository: flipPairs, errors: flipPairsErrors })
