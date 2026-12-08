import { playComboCheckResponseSchema, playComboFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type {
  PlayComboCheckInput,
  PlayComboCheckResponse,
  PlayComboFinishInput,
  PlayComboFinishResponse,
} from './types'

export const comboPlayApi = {
  check: (source: PlaySource, input: PlayComboCheckInput): Promise<PlayComboCheckResponse> =>
    apiRequest(`${playApiPath(source)}/combo/check`, playComboCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayComboFinishInput): Promise<PlayComboFinishResponse> =>
    apiRequest(`${playApiPath(source)}/combo/finish`, playComboFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
