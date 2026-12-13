import {
  playMissingLettersCheckResponseSchema,
  playMissingLettersFinishResponseSchema,
} from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type {
  PlayMissingLettersCheckInput,
  PlayMissingLettersCheckResponse,
  PlayMissingLettersFinishInput,
  PlayMissingLettersFinishResponse,
} from './types'

export const missingLettersPlayApi = {
  check: (source: PlaySource, input: PlayMissingLettersCheckInput): Promise<PlayMissingLettersCheckResponse> =>
    apiRequest(`${playApiPath(source)}/missing-letters/check`, playMissingLettersCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayMissingLettersFinishInput): Promise<PlayMissingLettersFinishResponse> =>
    apiRequest(`${playApiPath(source)}/missing-letters/finish`, playMissingLettersFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
