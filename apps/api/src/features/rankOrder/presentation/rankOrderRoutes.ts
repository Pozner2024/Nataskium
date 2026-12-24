import { type RankOrderInput, type RankOrderResponse, rankOrderInputSchema } from '@nataskium/shared/schemas'
import type { ImageUrl } from '../../../shared/application'
import { type ActivityRouterAccess, activityResponseBase, imageUrlOf, makeActivityRouter } from '../../../shared/presentation'
import { rankOrderErrors } from '../application/rankOrderUseCases'
import type { StoredRankOrder } from '../types'

export const RANK_ORDER_ROUTES_BASE_PATH = '/api/rank-order'

export type RankOrderRouterDeps = ActivityRouterAccess & {
  getRankOrder: (teacherId: string, id: string) => Promise<StoredRankOrder>
  createRankOrder: (teacherId: string, input: RankOrderInput) => Promise<StoredRankOrder>
  updateRankOrder: (teacherId: string, id: string, input: RankOrderInput, expectedRevision?: Date) => Promise<StoredRankOrder>
  deleteRankOrder: (teacherId: string, id: string) => Promise<void>
  imageUrl: ImageUrl
}

function toRankOrderResponse(activity: StoredRankOrder, imageUrl: ImageUrl): RankOrderResponse {
  return {
    ...activityResponseBase(activity),
    prompt: activity.prompt,
    startLabel: activity.startLabel,
    endLabel: activity.endLabel,
    items: activity.items.map(({ text, imageId }) => ({ text, imageId, imageUrl: imageUrlOf(imageUrl, imageId) })),
  }
}

export function makeRankOrderRouter({ getRankOrder, createRankOrder, updateRankOrder, deleteRankOrder, imageUrl, ...access }: RankOrderRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getRankOrder,
    create: createRankOrder,
    update: updateRankOrder,
    remove: deleteRankOrder,
    inputSchema: rankOrderInputSchema,
    notFound: rankOrderErrors.notFound,
    toResponse: (activity) => toRankOrderResponse(activity, imageUrl),
  })
}
