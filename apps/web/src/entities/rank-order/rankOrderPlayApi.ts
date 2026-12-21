import { playRankOrderCheckResponseSchema, playRankOrderFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayRankOrderCheckInput,
  PlayRankOrderCheckResponse,
  PlayRankOrderFinishInput,
  PlayRankOrderFinishResponse,
} from './types'

export const rankOrderPlayApi = {
  check: (source: PlaySource, input: PlayRankOrderCheckInput): Promise<PlayRankOrderCheckResponse> =>
    playRequest(source, '/rank-order/check', playRankOrderCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayRankOrderFinishInput): Promise<PlayRankOrderFinishResponse> =>
    playRequest(source, '/rank-order/finish', playRankOrderFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
