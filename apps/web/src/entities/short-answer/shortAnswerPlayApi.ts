import { playShortAnswerCheckResponseSchema, playShortAnswerFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayShortAnswerCheckInput,
  PlayShortAnswerCheckResponse,
  PlayShortAnswerFinishInput,
  PlayShortAnswerFinishResponse,
} from './types'

export const shortAnswerPlayApi = {
  check: (source: PlaySource, input: PlayShortAnswerCheckInput): Promise<PlayShortAnswerCheckResponse> =>
    playRequest(source, '/short-answer/check', playShortAnswerCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayShortAnswerFinishInput): Promise<PlayShortAnswerFinishResponse> =>
    playRequest(source, '/short-answer/finish', playShortAnswerFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
