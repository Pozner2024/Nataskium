import type { PlayMissingLettersCheckResponse } from '@/entities/missing-letters'

export type MissingLettersPlayPhase = 'playing' | 'result'
export type WordCheckState = PlayMissingLettersCheckResponse

export interface WordReviewItem {
  segments: string[]
  hint: string
  studentAnswers: (string | null)[]
  results: boolean[]
  correctAnswers: string[]
}
