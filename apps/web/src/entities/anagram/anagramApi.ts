import { anagramResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { AnagramInput, AnagramResponse } from './types'

export const anagramApi = {
  get: (id: string, accessToken: string): Promise<AnagramResponse> =>
    apiRequest(`/anagram/${encodeURIComponent(id)}`, anagramResponseSchema, { method: 'GET', accessToken }),

  create: (input: AnagramInput, accessToken: string): Promise<AnagramResponse> =>
    apiRequest('/anagram', anagramResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: AnagramInput, accessToken: string, updatedAt?: string): Promise<AnagramResponse> =>
    apiRequest(`/anagram/${encodeURIComponent(id)}`, anagramResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/anagram/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
