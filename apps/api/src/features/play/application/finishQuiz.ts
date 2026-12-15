import { QUESTION_POINTS, scoreQuestion, summarizeQuiz } from '@nataskium/shared/grading'
import { QUIZ_ACTIVITY, type PlayFinishInput, type PlayFinishResponse } from '@nataskium/shared/schemas'
import type { PlayQuizSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { assertSelectionFits, correctIndexes } from './answerValidation'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeFinishQuiz(deps: { quizzes: PlayQuizSource; recordStats?: PlayStatsRecorder }) {
  return async function finishQuiz(shareToken: string, input: PlayFinishInput, context?: PlaySwitchContext): Promise<PlayFinishResponse> {
    const quiz = await loadPlayableQuiz(deps.quizzes, shareToken, context)
    if (input.version !== quizVersion(quiz)) throw playVersionConflict()
    if (input.answers.length !== quiz.questions.length) throw playInvalid('Wrong number of answers')

    const points = quiz.questions.map((question, index) => {
      const selected = input.answers[index] ?? []
      // Пустой ответ — «не отвечено» (например, вышло время): 0 баллов; непустой проверяется строго
      if (selected.length > 0) assertSelectionFits(question, selected)
      return scoreQuestion(selected, correctIndexes(question))
    })
    const result = summarizeQuiz(points, quiz.gradingScale, quiz.customGradingScale)
    if (deps.recordStats && !quiz.isSwitched && quiz.id) {
      await deps.recordStats({
        quizId: quiz.id,
        type: QUIZ_ACTIVITY,
        content: quiz.questions,
        percent: result.percent,
        itemCorrect: points.map((score) => score === QUESTION_POINTS),
      })
    }
    return { result }
  }
}
