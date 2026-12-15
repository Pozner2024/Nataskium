import { playRankOrderCheckResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type { PlayRankOrderCheckInput, PlayRankOrderCheckResponse } from './types'

export const rankOrderPlayApi = {
  check: (source: PlaySource, input: PlayRankOrderCheckInput): Promise<PlayRankOrderCheckResponse> =>
    playRequest(source, '/rank-order/check', playRankOrderCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
