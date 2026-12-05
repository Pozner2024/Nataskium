import { playRankOrderCheckResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type { PlayRankOrderCheckInput, PlayRankOrderCheckResponse } from './types'

export const rankOrderPlayApi = {
  check: (source: PlaySource, input: PlayRankOrderCheckInput): Promise<PlayRankOrderCheckResponse> =>
    apiRequest(`${playApiPath(source)}/rank-order/check`, playRankOrderCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
