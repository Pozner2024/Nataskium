import { playWordSearchCheckResponseSchema, playWordSearchFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type {
  PlayWordSearchCheckInput,
  PlayWordSearchCheckResponse,
  PlayWordSearchFinishInput,
  PlayWordSearchFinishResponse,
} from './types'

export const wordSearchPlayApi = {
  check: (source: PlaySource, input: PlayWordSearchCheckInput): Promise<PlayWordSearchCheckResponse> =>
    apiRequest(`${playApiPath(source)}/word-search/check`, playWordSearchCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayWordSearchFinishInput): Promise<PlayWordSearchFinishResponse> =>
    apiRequest(`${playApiPath(source)}/word-search/finish`, playWordSearchFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
