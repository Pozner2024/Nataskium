import { comboResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { ComboInput, ComboResponse } from './types'

export const comboApi = {
  get: (id: string, accessToken: string): Promise<ComboResponse> =>
    apiRequest(`/combo/${encodeURIComponent(id)}`, comboResponseSchema, { method: 'GET', accessToken }),

  create: (input: ComboInput, accessToken: string): Promise<ComboResponse> =>
    apiRequest('/combo', comboResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: ComboInput, accessToken: string, updatedAt?: string): Promise<ComboResponse> =>
    apiRequest(`/combo/${encodeURIComponent(id)}`, comboResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/combo/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
