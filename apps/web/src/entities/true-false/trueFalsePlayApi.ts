import { playTrueFalseCheckResponseSchema, playTrueFalseFinishResponseSchema } from '@nataskium/shared/schemas'
import { type PlaySource, playRequest } from '@/shared'
import type {
  PlayTrueFalseCheckInput,
  PlayTrueFalseCheckResponse,
  PlayTrueFalseFinishInput,
  PlayTrueFalseFinishResponse,
} from './types'

// Публичные маршруты игры (ссылка учителя или библиотека). Задание загружается общим playApi.get: один адрес для всех типов
export const trueFalsePlayApi = {
  check: (source: PlaySource, input: PlayTrueFalseCheckInput): Promise<PlayTrueFalseCheckResponse> =>
    playRequest(source, '/true-false/check', playTrueFalseCheckResponseSchema, {
      method: 'POST',
      body: input,
    }),

  finish: (source: PlaySource, input: PlayTrueFalseFinishInput): Promise<PlayTrueFalseFinishResponse> =>
    playRequest(source, '/true-false/finish', playTrueFalseFinishResponseSchema, {
      method: 'POST',
      body: input,
    }),
}
