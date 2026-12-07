import { playShortAnswerCheckResponseSchema, playShortAnswerFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type {
  PlayShortAnswerCheckInput,
  PlayShortAnswerCheckResponse,
  PlayShortAnswerFinishInput,
  PlayShortAnswerFinishResponse,
} from './types'

export const shortAnswerPlayApi = {
  check: (source: PlaySource, input: PlayShortAnswerCheckInput): Promise<PlayShortAnswerCheckResponse> =>
    apiRequest(`${playApiPath(source)}/short-answer/check`, playShortAnswerCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayShortAnswerFinishInput): Promise<PlayShortAnswerFinishResponse> =>
    apiRequest(`${playApiPath(source)}/short-answer/finish`, playShortAnswerFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
