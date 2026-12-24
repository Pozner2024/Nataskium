import { type WordSearchInput, type WordSearchResponse, wordSearchInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseBase, makeActivityRouter } from '../../../shared/presentation'
import { wordSearchErrors } from '../application/wordSearchUseCases'
import type { StoredWordSearch } from '../types'

export const WORD_SEARCH_ROUTES_BASE_PATH = '/api/word-search'

export type WordSearchRouterDeps = ActivityRouterAccess & {
  getWordSearch: (teacherId: string, id: string) => Promise<StoredWordSearch>
  createWordSearch: (teacherId: string, input: WordSearchInput) => Promise<StoredWordSearch>
  updateWordSearch: (teacherId: string, id: string, input: WordSearchInput, expectedRevision?: Date) => Promise<StoredWordSearch>
  deleteWordSearch: (teacherId: string, id: string) => Promise<void>
}

function toWordSearchResponse(activity: StoredWordSearch): WordSearchResponse {
  return {
    ...activityResponseBase(activity),
    content: activity.content,
  }
}

export function makeWordSearchRouter({ getWordSearch, createWordSearch, updateWordSearch, deleteWordSearch, ...access }: WordSearchRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getWordSearch,
    create: createWordSearch,
    update: updateWordSearch,
    remove: deleteWordSearch,
    inputSchema: wordSearchInputSchema,
    notFound: wordSearchErrors.notFound,
    toResponse: toWordSearchResponse,
  })
}
