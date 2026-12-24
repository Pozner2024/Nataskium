import type { RankOrderInput } from '@nataskium/shared/schemas'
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
import type { RankOrderRepository, RankOrderWriteDeps } from '../types'

export type CreateRankOrderDeps = RankOrderWriteDeps & ActivityCodeGenerators
export type CreateRankOrderOptions = CreateActivityOptions

export const rankOrderErrors = activityErrors({ notFound: 'Activity not found', limitReached: 'Quiz limit reached' })

const imageActivity = ({ rankOrder, transaction, imageFiles }: RankOrderWriteDeps): ImageActivityDeps<RankOrderInput> => ({
  repository: rankOrder,
  transaction: (work) => transaction((tx) => work({ repository: tx.rankOrder, images: tx.images })),
  imageFiles,
  errors: rankOrderErrors,
  imageIdsOf: (input) => input.items.map(({ imageId }) => imageId).filter((id) => id !== null),
  label: 'Rank order',
})

export const makeCreateRankOrder = ({ generateShareToken, generateJoinCode, ...deps }: CreateRankOrderDeps) =>
  makeCreateImageActivity({ ...imageActivity(deps), generateShareToken, generateJoinCode })
export const makeGetRankOrder = (rankOrder: RankOrderRepository) => makeGetActivity({ repository: rankOrder, errors: rankOrderErrors })
export const makeUpdateRankOrder = (deps: RankOrderWriteDeps) => makeUpdateImageActivity(imageActivity(deps))
export const makeDeleteRankOrder = ({ rankOrder }: { rankOrder: RankOrderRepository }) => makeDeleteActivity({ repository: rankOrder, errors: rankOrderErrors })
