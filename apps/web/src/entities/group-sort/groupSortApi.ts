import { groupSortResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { GroupSortInput, GroupSortResponse } from './types'

export const groupSortApi = {
  get: (id: string, accessToken: string): Promise<GroupSortResponse> =>
    apiRequest(`/group-sort/${encodeURIComponent(id)}`, groupSortResponseSchema, { method: 'GET', accessToken }),

  create: (input: GroupSortInput, accessToken: string): Promise<GroupSortResponse> =>
    apiRequest('/group-sort', groupSortResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: GroupSortInput, accessToken: string, updatedAt?: string): Promise<GroupSortResponse> =>
    apiRequest(`/group-sort/${encodeURIComponent(id)}`, groupSortResponseSchema, { method: 'PATCH', body: input, accessToken, ifMatch: updatedAt === undefined ? undefined : `"${id}:${updatedAt}"` }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/group-sort/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
