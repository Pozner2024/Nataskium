import { type ShortAnswerInput, type ShortAnswerResponse, shortAnswerInputSchema } from '@nataskium/shared/schemas'
import type { ImageUrl } from '../../../shared/application'
import { type ActivityRouterAccess, activityResponseBase, imageUrlOf, makeActivityRouter } from '../../../shared/presentation'
import { shortAnswerErrors } from '../application/shortAnswerUseCases'
import type { StoredShortAnswer } from '../types'

export const SHORT_ANSWER_ROUTES_BASE_PATH = '/api/short-answer'

export type ShortAnswerRouterDeps = ActivityRouterAccess & {
  getShortAnswer: (teacherId: string, id: string) => Promise<StoredShortAnswer>
  createShortAnswer: (teacherId: string, input: ShortAnswerInput) => Promise<StoredShortAnswer>
  updateShortAnswer: (teacherId: string, id: string, input: ShortAnswerInput, expectedRevision?: Date) => Promise<StoredShortAnswer>
  deleteShortAnswer: (teacherId: string, id: string) => Promise<void>
  imageUrl: ImageUrl
}

function toShortAnswerResponse(activity: StoredShortAnswer, imageUrl: ImageUrl): ShortAnswerResponse {
  return {
    ...activityResponseBase(activity),
    shuffleQuestions: activity.shuffleQuestions,
    questions: activity.questions.map(({ text, imageId, answers }) => ({ text, imageId, imageUrl: imageUrlOf(imageUrl, imageId), answers })),
  }
}

export function makeShortAnswerRouter({ getShortAnswer, createShortAnswer, updateShortAnswer, deleteShortAnswer, imageUrl, ...access }: ShortAnswerRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getShortAnswer,
    create: createShortAnswer,
    update: updateShortAnswer,
    remove: deleteShortAnswer,
    inputSchema: shortAnswerInputSchema,
    notFound: shortAnswerErrors.notFound,
    toResponse: (activity) => toShortAnswerResponse(activity, imageUrl),
  })
}
