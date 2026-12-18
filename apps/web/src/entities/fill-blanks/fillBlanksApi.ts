import { fillBlanksResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { FillBlanksInput, FillBlanksResponse } from './types'

// Маршруты кабинета /api/fill-blanks/*. Список — общий (quizApi.list). Ответ плоский (без обёртки)
export const fillBlanksApi = {
  get: (id: string, accessToken: string): Promise<FillBlanksResponse> =>
    apiRequest(`/fill-blanks/${encodeURIComponent(id)}`, fillBlanksResponseSchema, { method: 'GET', accessToken }),

  create: (input: FillBlanksInput, accessToken: string): Promise<FillBlanksResponse> =>
    apiRequest('/fill-blanks', fillBlanksResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: FillBlanksInput, accessToken: string, updatedAt?: string): Promise<FillBlanksResponse> =>
    apiRequest(`/fill-blanks/${encodeURIComponent(id)}`, fillBlanksResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/fill-blanks/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
