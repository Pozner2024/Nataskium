import { puzzleResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, apiRequestWithoutBody } from '@/shared'
import type { PuzzleInput, PuzzleResponse } from './types'

export const puzzleApi = {
  get: (id: string, accessToken: string): Promise<PuzzleResponse> =>
    apiRequest(`/puzzles/${encodeURIComponent(id)}`, puzzleResponseSchema, { method: 'GET', accessToken }),

  create: (input: PuzzleInput, accessToken: string): Promise<PuzzleResponse> =>
    apiRequest('/puzzles', puzzleResponseSchema, { method: 'POST', body: input, accessToken }),

  update: (id: string, input: PuzzleInput, accessToken: string, updatedAt: string): Promise<PuzzleResponse> =>
    apiRequest(`/puzzles/${encodeURIComponent(id)}`, puzzleResponseSchema, {
      method: 'PATCH',
      body: input,
      accessToken,
      ifMatch: `"${id}:${updatedAt}"`,
    }),

  remove: (id: string, accessToken: string): Promise<void> =>
    apiRequestWithoutBody(`/puzzles/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken }),
}
