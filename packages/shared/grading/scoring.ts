import { calculatePercent, gradeByScale, type GradeThreshold } from './grading'
import { resolveGradingThresholds, type GradingScaleValue } from './scales'

// НОК 1…5: баллы за вопрос остаются целыми при любом числе правильных (их не больше 5, так как неправильный есть всегда)
export const QUESTION_POINTS = 60

export type QuizResult = {
  percent: number
  grade: string | null
  gradeTranslation?: 'pass' | 'fail'
  correctCount: number
  partialCount: number
  totalCount: number
}

// selected без дублей; валидация входа — на стороне схемы и use-case
export function scoreQuestion(selected: readonly number[], correct: readonly number[]): number {
  const hits = selected.filter((index) => correct.includes(index)).length
  return (hits * QUESTION_POINTS) / correct.length
}

export function summarizeQuiz(
  points: readonly number[],
  scale: GradingScaleValue | null,
  customThresholds?: readonly GradeThreshold[] | null,
): QuizResult {
  const sum = points.reduce((total, value) => total + value, 0)
  const exact = calculatePercent(sum, points.length * QUESTION_POINTS)
  const thresholds = resolveGradingThresholds(scale, customThresholds)
  const grade = thresholds ? gradeByScale(exact, thresholds) : null

  return {
    // Оценка считается по точному проценту, ученику показывается целая часть
    percent: Math.floor(exact),
    grade,
    ...(scale === 'passfail' && (grade === 'pass' || grade === 'fail') ? { gradeTranslation: grade } : {}),
    correctCount: points.filter((value) => value === QUESTION_POINTS).length,
    partialCount: points.filter((value) => value > 0 && value < QUESTION_POINTS).length,
    totalCount: points.length,
  }
}
