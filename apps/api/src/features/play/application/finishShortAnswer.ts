import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import {
  SHORT_ANSWER_ACTIVITY,
  type PlayShortAnswerFinishInput,
  type PlayShortAnswerFinishResponse,
} from '@nataskium/shared/schemas'
import type { PlayShortAnswerSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { gradeShortAnswer } from './gradeShortAnswer'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

// answers[i] — строка ответа на вопрос i, null — «не отвечено» (0 баллов, ADR-0012)
export function makeFinishShortAnswer(deps: { shortAnswer: PlayShortAnswerSource; recordStats?: PlayStatsRecorder }) {
  return async function finishShortAnswer(
    shareToken: string,
    input: PlayShortAnswerFinishInput,
    context?: PlaySwitchContext,
  ): Promise<PlayShortAnswerFinishResponse> {
    const activity = await loadPlayableQuiz(deps.shortAnswer, shareToken, context)
    if (input.version !== quizVersion(activity)) throw playVersionConflict()
    if (input.answers.length !== activity.questions.length) throw playInvalid('Wrong number of answers')

    const hits = gradeShortAnswer(activity.questions, input.answers)
    const result = summarizeQuiz(
      hits.map((hit) => (hit ? QUESTION_POINTS : NO_POINTS)),
      activity.gradingScale,
      activity.customGradingScale,
    )
    if (deps.recordStats && !activity.isSwitched && activity.id) {
      await deps.recordStats({
        quizId: activity.id,
        type: SHORT_ANSWER_ACTIVITY,
        content: activity.questions,
        percent: result.percent,
        itemCorrect: hits,
      })
    }
    if (!activity.showAnswers) return { result }
    return {
      result,
      review: activity.questions.map((question, index) => ({
        correct: hits[index] ?? false,
        correctAnswer: question.answers[0] ?? '',
      })),
    }
  }
}
