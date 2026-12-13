import { folderListResponseSchema, folderResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { FolderInput, FolderListResponse, FolderResponse } from './types'

export const folderApi = {
  list: (accessToken: string): Promise<FolderListResponse> =>
    apiRequest('/folders', folderListResponseSchema, { method: 'GET', accessToken }),

  create: (input: FolderInput, accessToken: string): Promise<FolderResponse> =>
    apiRequest('/folders', folderResponseSchema, { method: 'POST', body: input, accessToken }),

  rename: (id: string, input: FolderInput, accessToken: string): Promise<FolderResponse> =>
    apiRequest(`/folders/${encodeURIComponent(id)}`, folderResponseSchema, {
      method: 'PATCH',
      body: input,
      accessToken,
    }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/folders/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
