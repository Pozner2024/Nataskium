import { playGroupSortFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type { PlayGroupSortFinishInput, PlayGroupSortFinishResponse } from './types'

export const groupSortPlayApi = {
  finish: (source: PlaySource, input: PlayGroupSortFinishInput): Promise<PlayGroupSortFinishResponse> =>
    playRequest(source, '/group-sort/finish', playGroupSortFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
