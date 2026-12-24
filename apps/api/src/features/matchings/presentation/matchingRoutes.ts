import { type MatchingInput, type MatchingResponse, matchingInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseSettings, makeActivityRouter } from '../../../shared/presentation'
import { matchingErrors } from '../application/matchingUseCases'
import type { StoredMatching } from '../types'

export const MATCHING_ROUTES_BASE_PATH = '/api/matchings'

export type MatchingRouterDeps = ActivityRouterAccess & {
  getMatching: (teacherId: string, id: string) => Promise<StoredMatching>
  createMatching: (teacherId: string, input: MatchingInput) => Promise<StoredMatching>
  updateMatching: (teacherId: string, id: string, input: MatchingInput, expectedRevision?: Date) => Promise<StoredMatching>
  deleteMatching: (teacherId: string, id: string) => Promise<void>
}

function toMatchingResponse(activity: StoredMatching): MatchingResponse {
  return {
    matching: {
      ...activityResponseSettings(activity),
      pairs: activity.pairs.map(({ term, definition }) => ({ term, definition })),
    },
  }
}

export function makeMatchingRouter({ getMatching, createMatching, updateMatching, deleteMatching, ...access }: MatchingRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getMatching,
    create: createMatching,
    update: updateMatching,
    remove: deleteMatching,
    inputSchema: matchingInputSchema,
    notFound: matchingErrors.notFound,
    toResponse: toMatchingResponse,
  })
}
