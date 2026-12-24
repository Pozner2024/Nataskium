import { type CrosswordInput, type CrosswordResponse, crosswordInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseBase, makeActivityRouter } from '../../../shared/presentation'
import { crosswordErrors } from '../application/crosswordUseCases'
import type { StoredCrossword } from '../types'

export const CROSSWORD_ROUTES_BASE_PATH = '/api/crossword'

export type CrosswordRouterDeps = ActivityRouterAccess & {
  getCrossword: (teacherId: string, id: string) => Promise<StoredCrossword>
  createCrossword: (teacherId: string, input: CrosswordInput) => Promise<StoredCrossword>
  updateCrossword: (teacherId: string, id: string, input: CrosswordInput, expectedRevision?: Date) => Promise<StoredCrossword>
  deleteCrossword: (teacherId: string, id: string) => Promise<void>
}

function toCrosswordResponse(activity: StoredCrossword): CrosswordResponse {
  return {
    ...activityResponseBase(activity),
    content: activity.content,
  }
}

export function makeCrosswordRouter({ getCrossword, createCrossword, updateCrossword, deleteCrossword, ...access }: CrosswordRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getCrossword,
    create: createCrossword,
    update: updateCrossword,
    remove: deleteCrossword,
    inputSchema: crosswordInputSchema,
    notFound: crosswordErrors.notFound,
    toResponse: toCrosswordResponse,
  })
}
