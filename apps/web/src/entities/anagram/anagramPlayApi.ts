import { playAnagramCheckResponseSchema, playAnagramFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type {
  PlayAnagramCheckInput,
  PlayAnagramCheckResponse,
  PlayAnagramFinishInput,
  PlayAnagramFinishResponse,
} from './types'

export const anagramPlayApi = {
  check: (source: PlaySource, input: PlayAnagramCheckInput): Promise<PlayAnagramCheckResponse> =>
    apiRequest(`${playApiPath(source)}/anagram/check`, playAnagramCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayAnagramFinishInput): Promise<PlayAnagramFinishResponse> =>
    apiRequest(`${playApiPath(source)}/anagram/finish`, playAnagramFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
