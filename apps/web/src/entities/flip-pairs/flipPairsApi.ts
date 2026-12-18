import { flipPairsResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { FlipPairsInput, FlipPairsResponse } from './types'

export const flipPairsApi = {
  get: (id: string, accessToken: string): Promise<FlipPairsResponse> =>
    apiRequest(`/flip-pairs/${encodeURIComponent(id)}`, flipPairsResponseSchema, { method: 'GET', accessToken }),

  create: (input: FlipPairsInput, accessToken: string): Promise<FlipPairsResponse> =>
    apiRequest('/flip-pairs', flipPairsResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: FlipPairsInput, accessToken: string, updatedAt?: string): Promise<FlipPairsResponse> =>
    apiRequest(`/flip-pairs/${encodeURIComponent(id)}`, flipPairsResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/flip-pairs/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
