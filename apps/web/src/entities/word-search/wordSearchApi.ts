import { wordSearchResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { WordSearchInput, WordSearchResponse } from './types'

export const wordSearchApi = {
  get: (id: string, accessToken: string): Promise<WordSearchResponse> =>
    apiRequest(`/word-search/${encodeURIComponent(id)}`, wordSearchResponseSchema, { method: 'GET', accessToken }),

  create: (input: WordSearchInput, accessToken: string): Promise<WordSearchResponse> =>
    apiRequest('/word-search', wordSearchResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: WordSearchInput, accessToken: string, updatedAt?: string): Promise<WordSearchResponse> =>
    apiRequest(`/word-search/${encodeURIComponent(id)}`, wordSearchResponseSchema, {
      method: 'PATCH',
      body: input,
      accessToken,
      ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"`,
    }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/word-search/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
