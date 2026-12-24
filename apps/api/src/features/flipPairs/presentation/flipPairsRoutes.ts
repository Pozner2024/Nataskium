import { type FlipPairsInput, type FlipPairsResponse, flipPairsInputSchema } from '@nataskium/shared/schemas'
import type { ImageUrl } from '../../../shared/application'
import { type ActivityRouterAccess, activityResponseUngraded, imageUrlOf, makeActivityRouter } from '../../../shared/presentation'
import { flipPairsErrors } from '../application/flipPairsUseCases'
import type { StoredFlipPairs } from '../types'

export const FLIP_PAIRS_ROUTES_BASE_PATH = '/api/flip-pairs'

export type FlipPairsRouterDeps = ActivityRouterAccess & {
  getFlipPairs: (teacherId: string, id: string) => Promise<StoredFlipPairs>
  createFlipPairs: (teacherId: string, input: FlipPairsInput) => Promise<StoredFlipPairs>
  updateFlipPairs: (teacherId: string, id: string, input: FlipPairsInput, expectedRevision?: Date) => Promise<StoredFlipPairs>
  deleteFlipPairs: (teacherId: string, id: string) => Promise<void>
  imageUrl: ImageUrl
}

function toFlipPairsResponse(activity: StoredFlipPairs, imageUrl: ImageUrl): FlipPairsResponse {
  return {
    ...activityResponseUngraded(activity),
    cards: activity.cards.map(({ text, imageId }) => ({ text, imageId, imageUrl: imageUrlOf(imageUrl, imageId) })),
  }
}

export function makeFlipPairsRouter({ getFlipPairs, createFlipPairs, updateFlipPairs, deleteFlipPairs, imageUrl, ...access }: FlipPairsRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getFlipPairs,
    create: createFlipPairs,
    update: updateFlipPairs,
    remove: deleteFlipPairs,
    inputSchema: flipPairsInputSchema,
    notFound: flipPairsErrors.notFound,
    toResponse: (activity) => toFlipPairsResponse(activity, imageUrl),
  })
}
