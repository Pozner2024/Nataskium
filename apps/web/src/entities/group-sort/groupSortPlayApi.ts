import { playGroupSortFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type { PlayGroupSortFinishInput, PlayGroupSortFinishResponse } from './types'

export const groupSortPlayApi = {
  finish: (source: PlaySource, input: PlayGroupSortFinishInput): Promise<PlayGroupSortFinishResponse> =>
    apiRequest(`${playApiPath(source)}/group-sort/finish`, playGroupSortFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
