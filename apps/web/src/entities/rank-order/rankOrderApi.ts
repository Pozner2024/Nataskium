import { rankOrderResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { RankOrderInput, RankOrderResponse } from './types'

export const rankOrderApi = {
  get: (id: string, accessToken: string): Promise<RankOrderResponse> =>
    apiRequest(`/rank-order/${encodeURIComponent(id)}`, rankOrderResponseSchema, { method: 'GET', accessToken }),

  create: (input: RankOrderInput, accessToken: string): Promise<RankOrderResponse> =>
    apiRequest('/rank-order', rankOrderResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: RankOrderInput, accessToken: string, updatedAt?: string): Promise<RankOrderResponse> =>
    apiRequest(`/rank-order/${encodeURIComponent(id)}`, rankOrderResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/rank-order/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
