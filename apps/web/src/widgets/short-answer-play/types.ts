export type ShortAnswerPhase = 'question' | 'result'
export type ShortAnswerStatus = 'loading' | 'ready' | 'notFound' | 'changed' | 'failed'

export type ShortAnswerCheckState = {
  correct: boolean
  correctAnswer: string
}
