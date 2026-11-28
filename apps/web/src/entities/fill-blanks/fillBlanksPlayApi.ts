import { playFillBlanksFinishResponseSchema } from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playApiPath } from '@/shared'
import type { PlayFillBlanksFinishInput, PlayFillBlanksFinishResponse } from './types'

// Публичный маршрут завершения игры. Загрузка задания — через общий playApi.get
export const fillBlanksPlayApi = {
  finish: (source: PlaySource, input: PlayFillBlanksFinishInput): Promise<PlayFillBlanksFinishResponse> =>
    apiRequest(`${playApiPath(source)}/fill-blanks/finish`, playFillBlanksFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
