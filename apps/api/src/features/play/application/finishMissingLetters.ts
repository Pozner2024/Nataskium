import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import { isMissingLettersMatch } from '@nataskium/shared/missing-letters'
import {
  extractAllMissingLettersAnswers,
  MISSING_LETTERS_ACTIVITY,
  type PlayMissingLettersFinishInput,
  type PlayMissingLettersFinishResponse,
} from '@nataskium/shared/schemas'
import type { PlayMissingLettersSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

// answers[i] — ответ учащегося на i-й пропуск (плоский порядок по словам/тексту), null — не отвечено
export function makeFinishMissingLetters(deps: {
  missingLetters: PlayMissingLettersSource
  recordStats?: PlayStatsRecorder
}) {
  return async function finishMissingLetters(
    shareToken: string,
    input: PlayMissingLettersFinishInput,
    context?: PlaySwitchContext,
  ): Promise<PlayMissingLettersFinishResponse> {
    const activity = await loadPlayableQuiz(deps.missingLetters, shareToken, context)
    if (input.version !== quizVersion(activity)) throw playVersionConflict()

    const correctAnswers = extractAllMissingLettersAnswers(activity.content)
    if (input.answers.length !== correctAnswers.length) throw playInvalid('Wrong number of answers')

    const results = correctAnswers.map((expected, index) => {
      const student = input.answers[index]
      if (student === null || student === undefined) return false
      return isMissingLettersMatch(student, expected)
    })

    const result = summarizeQuiz(
      results.map((hit) => (hit ? QUESTION_POINTS : NO_POINTS)),
      activity.gradingScale,
      activity.customGradingScale,
    )
    if (deps.recordStats && !activity.isSwitched && activity.id) {
      await deps.recordStats({
        quizId: activity.id,
        type: MISSING_LETTERS_ACTIVITY,
        content: activity.content,
        percent: result.percent,
        itemCorrect: results,
      })
    }
    if (!activity.showAnswers) return { result }
    return {
      result,
      review: { results, correctAnswers },
    }
  }
}
