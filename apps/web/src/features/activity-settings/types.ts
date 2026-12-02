import type { GradingScaleType } from '@nataskium/shared/grading'
import type { IntroThemeKey, QuizTimer } from '@nataskium/shared/schemas'

export type ActivitySettingsValue = {
  showAnswers: boolean
  gradingScale: GradingScaleType | null
  timer: QuizTimer
  introTheme: IntroThemeKey
}
