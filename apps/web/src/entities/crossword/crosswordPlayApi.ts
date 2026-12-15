import { playCrosswordCheckResponseSchema, playCrosswordFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayCrosswordCheckInput,
  PlayCrosswordCheckResponse,
  PlayCrosswordFinishInput,
  PlayCrosswordFinishResponse,
} from './types'

export const crosswordPlayApi = {
  check: (source: PlaySource, input: PlayCrosswordCheckInput): Promise<PlayCrosswordCheckResponse> =>
    playRequest(source, '/crossword/check', playCrosswordCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayCrosswordFinishInput): Promise<PlayCrosswordFinishResponse> =>
    playRequest(source, '/crossword/finish', playCrosswordFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
