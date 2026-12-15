import { crosswordKey } from '@nataskium/shared/crossword'
import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import {
  CROSSWORD_ACTIVITY,
  type PlayCrosswordFinishInput,
  type PlayCrosswordFinishResponse,
} from '@nataskium/shared/schemas'
import type { PlayCrosswordSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishCrossword(deps: { crossword: PlayCrosswordSource; recordStats?: PlayStatsRecorder }) {
  return async function finishCrossword(
    shareToken: string,
    input: PlayCrosswordFinishInput,
    context?: PlaySwitchContext,
  ): Promise<PlayCrosswordFinishResponse> {
    const crossword = await loadPlayableQuiz(deps.crossword, shareToken, context)
    if (input.version !== quizVersion(crossword)) throw playVersionConflict()
    if (input.answers.length !== crossword.content.words.length) throw playInvalid('Wrong number of answers')

    const review = crossword.content.words.map((item, index) => {
      const answer = input.answers[index] ?? null
      return {
        correct: answer !== null && crosswordKey(answer) === crosswordKey(item.word),
        word: item.word,
      }
    })

    const result = summarizeQuiz(
      review.map((entry) => (entry.correct ? QUESTION_POINTS : NO_POINTS)),
      crossword.gradingScale,
      crossword.customGradingScale,
    )
    if (deps.recordStats && !crossword.isSwitched && crossword.id) {
      await deps.recordStats({
        quizId: crossword.id,
        type: CROSSWORD_ACTIVITY,
        content: crossword.content,
        percent: result.percent,
        itemCorrect: review.map((entry) => entry.correct),
      })
    }
    if (!crossword.showAnswers) return { result }
    return { result, review }
  }
}
