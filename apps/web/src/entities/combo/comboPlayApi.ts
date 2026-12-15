import { playComboCheckResponseSchema, playComboFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayComboCheckInput,
  PlayComboCheckResponse,
  PlayComboFinishInput,
  PlayComboFinishResponse,
} from './types'

export const comboPlayApi = {
  check: (source: PlaySource, input: PlayComboCheckInput): Promise<PlayComboCheckResponse> =>
    playRequest(source, '/combo/check', playComboCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayComboFinishInput): Promise<PlayComboFinishResponse> =>
    playRequest(source, '/combo/finish', playComboFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
