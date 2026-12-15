import { playAnagramCheckResponseSchema, playAnagramFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayAnagramCheckInput,
  PlayAnagramCheckResponse,
  PlayAnagramFinishInput,
  PlayAnagramFinishResponse,
} from './types'

export const anagramPlayApi = {
  check: (source: PlaySource, input: PlayAnagramCheckInput): Promise<PlayAnagramCheckResponse> =>
    playRequest(source, '/anagram/check', playAnagramCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayAnagramFinishInput): Promise<PlayAnagramFinishResponse> =>
    playRequest(source, '/anagram/finish', playAnagramFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
