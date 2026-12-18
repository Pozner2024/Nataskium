import { shortAnswerResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { ShortAnswerInput, ShortAnswerResponse } from './types'

export const shortAnswerApi = {
  get: (id: string, accessToken: string): Promise<ShortAnswerResponse> =>
    apiRequest(`/short-answer/${encodeURIComponent(id)}`, shortAnswerResponseSchema, { method: 'GET', accessToken }),

  create: (input: ShortAnswerInput, accessToken: string): Promise<ShortAnswerResponse> =>
    apiRequest('/short-answer', shortAnswerResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: ShortAnswerInput, accessToken: string, updatedAt?: string): Promise<ShortAnswerResponse> =>
    apiRequest(`/short-answer/${encodeURIComponent(id)}`, shortAnswerResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/short-answer/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
