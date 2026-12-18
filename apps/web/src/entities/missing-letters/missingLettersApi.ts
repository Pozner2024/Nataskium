import { missingLettersResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { MissingLettersInput, MissingLettersResponse } from './types'

export const missingLettersApi = {
  get: (id: string, accessToken: string): Promise<MissingLettersResponse> =>
    apiRequest(`/missing-letters/${encodeURIComponent(id)}`, missingLettersResponseSchema, {
      method: 'GET',
      accessToken,
    }),

  create: (input: MissingLettersInput, accessToken: string): Promise<MissingLettersResponse> =>
    apiRequest('/missing-letters', missingLettersResponseSchema, {
      method: 'POST',
      body: input,
      accessToken,
    }),

  update: (id: string, input: MissingLettersInput, accessToken: string, updatedAt?: string): Promise<MissingLettersResponse> =>
    apiRequest(`/missing-letters/${encodeURIComponent(id)}`, missingLettersResponseSchema, {
      method: 'PATCH',
      body: input,
      accessToken,
      ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"`,
    }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/missing-letters/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
