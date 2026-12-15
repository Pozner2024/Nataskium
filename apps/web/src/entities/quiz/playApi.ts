import {
  type PlayResolveCodeResponse,
  playActivityResponseSchema,
  playCheckResponseSchema,
  playFinishResponseSchema,
  playResolveCodeResponseSchema,
} from '@nataskium/shared/schemas'
import { apiRequest, type PlaySource, playRequest } from '@/shared'
import type { PlayActivityResponse, PlayCheckInput, PlayCheckResponse, PlayFinishInput, PlayFinishResponse } from './types'

// Публичные маршруты игры /api/play/* и /api/library/play/*: без авторизации (или с авторизацией владельца при смене шаблона)
export const playApi = {
  // Один адрес для задания любого типа: ответ различается по type
  get: (source: PlaySource): Promise<PlayActivityResponse> =>
    playRequest(source, '', playActivityResponseSchema, { method: 'GET' }),

  check: (source: PlaySource, input: PlayCheckInput): Promise<PlayCheckResponse> =>
    playRequest(source, '/check', playCheckResponseSchema, { method: 'POST', body: input }),

  finish: (source: PlaySource, input: PlayFinishInput): Promise<PlayFinishResponse> =>
    playRequest(source, '/finish', playFinishResponseSchema, { method: 'POST', body: input }),

  resolveCode: (code: string): Promise<PlayResolveCodeResponse> =>
    apiRequest('/play/resolve-code', playResolveCodeResponseSchema, { method: 'POST', body: { code } }),
}
