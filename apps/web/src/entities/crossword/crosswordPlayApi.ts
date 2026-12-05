import { playCrosswordCheckResponseSchema, playCrosswordFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type {
  PlayCrosswordCheckInput,
  PlayCrosswordCheckResponse,
  PlayCrosswordFinishInput,
  PlayCrosswordFinishResponse,
} from './types'

export const crosswordPlayApi = {
  check: (source: PlaySource, input: PlayCrosswordCheckInput): Promise<PlayCrosswordCheckResponse> =>
    apiRequest(`${playApiPath(source)}/crossword/check`, playCrosswordCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayCrosswordFinishInput): Promise<PlayCrosswordFinishResponse> =>
    apiRequest(`${playApiPath(source)}/crossword/finish`, playCrosswordFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
