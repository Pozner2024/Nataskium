import { crosswordKey } from '@nataskium/shared/crossword'
import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import type { PlayCrosswordFinishInput, PlayCrosswordFinishResponse } from '@nataskium/shared/schemas'
import type { PlayCrosswordSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishCrossword(deps: { crossword: PlayCrosswordSource }) {
  return async function finishCrossword(
    shareToken: string,
    input: PlayCrosswordFinishInput,
  ): Promise<PlayCrosswordFinishResponse> {
    const crossword = await loadPlayableQuiz(deps.crossword, shareToken)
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
    if (!crossword.showAnswers) return { result }
    return { result, review }
  }
}
