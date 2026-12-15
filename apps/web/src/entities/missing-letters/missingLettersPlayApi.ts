import {
  playMissingLettersCheckResponseSchema,
  playMissingLettersFinishResponseSchema,
} from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayMissingLettersCheckInput,
  PlayMissingLettersCheckResponse,
  PlayMissingLettersFinishInput,
  PlayMissingLettersFinishResponse,
} from './types'

export const missingLettersPlayApi = {
  check: (source: PlaySource, input: PlayMissingLettersCheckInput): Promise<PlayMissingLettersCheckResponse> =>
    playRequest(source, '/missing-letters/check', playMissingLettersCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayMissingLettersFinishInput): Promise<PlayMissingLettersFinishResponse> =>
    playRequest(source, '/missing-letters/finish', playMissingLettersFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
