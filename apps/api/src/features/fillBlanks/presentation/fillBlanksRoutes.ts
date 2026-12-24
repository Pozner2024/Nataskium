import { type FillBlanksInput, type FillBlanksResponse, fillBlanksInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseBase, makeActivityRouter } from '../../../shared/presentation'
import { fillBlanksErrors } from '../application/fillBlanksUseCases'
import type { StoredFillBlanks } from '../types'

export const FILL_BLANKS_ROUTES_BASE_PATH = '/api/fill-blanks'

export type FillBlanksRouterDeps = ActivityRouterAccess & {
  getFillBlanks: (teacherId: string, id: string) => Promise<StoredFillBlanks>
  createFillBlanks: (teacherId: string, input: FillBlanksInput) => Promise<StoredFillBlanks>
  updateFillBlanks: (teacherId: string, id: string, input: FillBlanksInput, expectedRevision?: Date) => Promise<StoredFillBlanks>
  deleteFillBlanks: (teacherId: string, id: string) => Promise<void>
}

function toFillBlanksResponse(activity: StoredFillBlanks): FillBlanksResponse {
  return {
    ...activityResponseBase(activity),
    segments: activity.segments,
    blanks: activity.blanks,
  }
}

export function makeFillBlanksRouter({ getFillBlanks, createFillBlanks, updateFillBlanks, deleteFillBlanks, ...access }: FillBlanksRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getFillBlanks,
    create: createFillBlanks,
    update: updateFillBlanks,
    remove: deleteFillBlanks,
    inputSchema: fillBlanksInputSchema,
    notFound: fillBlanksErrors.notFound,
    toResponse: toFillBlanksResponse,
  })
}
