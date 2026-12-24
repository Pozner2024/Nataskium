import { type TrueFalseInput, type TrueFalseResponse, trueFalseInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseSettings, makeActivityRouter } from '../../../shared/presentation'
import { trueFalseErrors } from '../application/trueFalseUseCases'
import type { StoredTrueFalse } from '../types'

export const TRUE_FALSE_ROUTES_BASE_PATH = '/api/true-false'

export type TrueFalseRouterDeps = ActivityRouterAccess & {
  getTrueFalse: (teacherId: string, id: string) => Promise<StoredTrueFalse>
  createTrueFalse: (teacherId: string, input: TrueFalseInput) => Promise<StoredTrueFalse>
  updateTrueFalse: (teacherId: string, id: string, input: TrueFalseInput, expectedRevision?: Date) => Promise<StoredTrueFalse>
  deleteTrueFalse: (teacherId: string, id: string) => Promise<void>
}

function toTrueFalseResponse(activity: StoredTrueFalse): TrueFalseResponse {
  return {
    trueFalse: {
      ...activityResponseSettings(activity),
      shuffleQuestions: activity.shuffleQuestions,
      items: activity.items.map(({ statement, answer }) => ({ statement, answer })),
    },
  }
}

export function makeTrueFalseRouter({ getTrueFalse, createTrueFalse, updateTrueFalse, deleteTrueFalse, ...access }: TrueFalseRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getTrueFalse,
    create: createTrueFalse,
    update: updateTrueFalse,
    remove: deleteTrueFalse,
    inputSchema: trueFalseInputSchema,
    notFound: trueFalseErrors.notFound,
    toResponse: toTrueFalseResponse,
  })
}
