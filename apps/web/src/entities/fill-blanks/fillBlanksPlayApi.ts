import { playFillBlanksFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type { PlayFillBlanksFinishInput, PlayFillBlanksFinishResponse } from './types'

// Публичный маршрут завершения игры. Загрузка задания — через общий playApi.get
export const fillBlanksPlayApi = {
  finish: (source: PlaySource, input: PlayFillBlanksFinishInput): Promise<PlayFillBlanksFinishResponse> =>
    playRequest(source, '/fill-blanks/finish', playFillBlanksFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
