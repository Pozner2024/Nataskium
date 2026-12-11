import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import { fillBlankKey, type PlayFillBlanksFinishInput, type PlayFillBlanksFinishResponse } from '@nataskium/shared/schemas'
import type { PlayFillBlanksSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishFillBlanks(deps: { fillBlanks: PlayFillBlanksSource }) {
  return async function finishFillBlanks(
    shareToken: string,
    input: PlayFillBlanksFinishInput,
  ): Promise<PlayFillBlanksFinishResponse> {
    const fillBlanks = await loadPlayableQuiz(deps.fillBlanks, shareToken)
    if (input.version !== quizVersion(fillBlanks)) throw playVersionConflict()
    if (input.answers.length !== fillBlanks.blanks.length) throw playInvalid('Wrong number of answers')

    const bankWords = new Set(fillBlanks.blanks)
    const seenKeys = new Set<string>()
    for (const answer of input.answers) {
      if (answer === null) continue
      if (!bankWords.has(answer)) throw playInvalid('Unknown word')
      const key = fillBlankKey(answer)
      if (seenKeys.has(key)) throw playInvalid('Duplicate word')
      seenKeys.add(key)
    }

    const results = fillBlanks.blanks.map((blank, index) => input.answers[index] === blank)
    const result = summarizeQuiz(
      results.map((hit) => (hit ? QUESTION_POINTS : NO_POINTS)),
      fillBlanks.gradingScale,
      fillBlanks.customGradingScale,
    )
    if (!fillBlanks.showAnswers) return { result }
    return { result, review: { blanks: [...fillBlanks.blanks], results } }
  }
}
