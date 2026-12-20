import type { GradingScaleType } from '@nataskium/shared/grading'
import type { AiGenerateResponse, IntroThemeKey, QuizTimer } from '@nataskium/shared/schemas'

export type AiAuthorizedRunner = <T>(work: (accessToken: string) => Promise<T>) => Promise<T>

export type AiFormSettings = {
  hiddenFromLibrary?: boolean
  showAnswers: boolean
  gradingScale: GradingScaleType | null
  timer: QuizTimer
  introTheme: IntroThemeKey
}

export type AiFormGeneratedPayload = {
  result: AiGenerateResponse
  settings: AiFormSettings
}
