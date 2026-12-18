import { crosswordResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { CrosswordInput, CrosswordResponse } from './types'

export const crosswordApi = {
  get: (id: string, accessToken: string): Promise<CrosswordResponse> =>
    apiRequest(`/crossword/${encodeURIComponent(id)}`, crosswordResponseSchema, { method: 'GET', accessToken }),

  create: (input: CrosswordInput, accessToken: string): Promise<CrosswordResponse> =>
    apiRequest('/crossword', crosswordResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: CrosswordInput, accessToken: string, updatedAt?: string): Promise<CrosswordResponse> =>
    apiRequest(`/crossword/${encodeURIComponent(id)}`, crosswordResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/crossword/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
