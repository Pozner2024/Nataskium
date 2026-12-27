import { createSlideSwap } from '../entrances/slideSwap'
import type { QuestionSwap } from '../types'

// Новый вопрос появляется сразу, радуга за карточкой поворачивается сама по себе
export function createNatureOfLightSwap(advance: () => void): QuestionSwap {
  const slide = createSlideSwap(false)
  return {
    enter(targets) {
      advance()
      return slide.enter(targets)
    },
    cancel: slide.cancel,
  }
}
