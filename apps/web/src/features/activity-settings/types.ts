import type { GradeThreshold, GradingScaleValue } from '@nataskium/shared/grading'
import type { IntroThemeKey, QuizTimer } from '@nataskium/shared/schemas'

export type ActivitySettingsValue = {
  hiddenFromLibrary?: boolean
  showAnswers: boolean
  shuffleQuestions?: boolean
  gradingScale: GradingScaleValue | null
  customGradingScale?: GradeThreshold[] | null
  timer: QuizTimer
  introTheme: IntroThemeKey
}
