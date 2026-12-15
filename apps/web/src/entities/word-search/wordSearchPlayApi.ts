import { playWordSearchCheckResponseSchema, playWordSearchFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayWordSearchCheckInput,
  PlayWordSearchCheckResponse,
  PlayWordSearchFinishInput,
  PlayWordSearchFinishResponse,
} from './types'

export const wordSearchPlayApi = {
  check: (source: PlaySource, input: PlayWordSearchCheckInput): Promise<PlayWordSearchCheckResponse> =>
    playRequest(source, '/word-search/check', playWordSearchCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayWordSearchFinishInput): Promise<PlayWordSearchFinishResponse> =>
    playRequest(source, '/word-search/finish', playWordSearchFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
