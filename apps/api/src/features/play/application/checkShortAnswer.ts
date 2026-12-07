import type { PlayShortAnswerCheckInput, PlayShortAnswerCheckResponse } from '@nataskium/shared/schemas'
import { isShortAnswerMatch } from '@nataskium/shared/short-answer'
import type { PlayShortAnswerSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playQuizNotFound, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckShortAnswer(deps: { shortAnswer: PlayShortAnswerSource }) {
  return async function checkShortAnswer(
    shareToken: string,
    input: PlayShortAnswerCheckInput,
  ): Promise<PlayShortAnswerCheckResponse> {
    const activity = await loadPlayableQuiz(deps.shortAnswer, shareToken)
    if (!activity.showAnswers) throw playQuizNotFound()
    if (input.version !== quizVersion(activity)) throw playVersionConflict()

    const question = activity.questions[input.questionIndex]
    if (question === undefined) throw playInvalid('Question index out of range')
    const correctAnswer = question.answers[0] ?? ''
    return {
      correct: isShortAnswerMatch(input.answer, question.answers),
      correctAnswer,
    }
  }
}
