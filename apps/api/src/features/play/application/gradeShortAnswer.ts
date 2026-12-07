import type { ShortAnswerQuestion } from '@nataskium/shared/schemas'
import { isShortAnswerMatch } from '@nataskium/shared/short-answer'

export function gradeShortAnswer(
  questions: readonly ShortAnswerQuestion[],
  answers: readonly (string | null)[],
): boolean[] {
  return questions.map((question, index) => {
    const answer = answers[index]
    if (answer === null || answer === undefined) return false
    return isShortAnswerMatch(answer, question.answers)
  })
}
