import { type MissingLettersInput, type MissingLettersResponse, type MissingLettersResponseContent, missingLettersInputSchema } from '@nataskium/shared/schemas'
import type { ImageUrl } from '../../../shared/application'
import { type ActivityRouterAccess, activityResponseBase, imageUrlOf, makeActivityRouter } from '../../../shared/presentation'
import { missingLettersErrors } from '../application/missingLettersUseCases'
import type { StoredMissingLetters } from '../types'

export const MISSING_LETTERS_ROUTES_BASE_PATH = '/api/missing-letters'

export type MissingLettersRouterDeps = ActivityRouterAccess & {
  getMissingLetters: (teacherId: string, id: string) => Promise<StoredMissingLetters>
  createMissingLetters: (teacherId: string, input: MissingLettersInput) => Promise<StoredMissingLetters>
  updateMissingLetters: (teacherId: string, id: string, input: MissingLettersInput, expectedRevision?: Date) => Promise<StoredMissingLetters>
  deleteMissingLetters: (teacherId: string, id: string) => Promise<void>
  imageUrl: ImageUrl
}

function toResponseContent(content: MissingLettersInput['content'], imageUrl: ImageUrl): MissingLettersResponseContent {
  if (content.format === 'text') return content
  return {
    format: 'words',
    answerMode: content.answerMode,
    items: content.items.map(({ word, hint, imageId, gaps }) => ({ word, hint, imageId, imageUrl: imageUrlOf(imageUrl, imageId), gaps })),
  }
}

function toMissingLettersResponse(activity: StoredMissingLetters, imageUrl: ImageUrl): MissingLettersResponse {
  return {
    ...activityResponseBase(activity),
    shuffleQuestions: activity.shuffleQuestions,
    content: toResponseContent(activity.content, imageUrl),
  }
}

export function makeMissingLettersRouter({ getMissingLetters, createMissingLetters, updateMissingLetters, deleteMissingLetters, imageUrl, ...access }: MissingLettersRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getMissingLetters,
    create: createMissingLetters,
    update: updateMissingLetters,
    remove: deleteMissingLetters,
    inputSchema: missingLettersInputSchema,
    notFound: missingLettersErrors.notFound,
    toResponse: (activity) => toMissingLettersResponse(activity, imageUrl),
  })
}
