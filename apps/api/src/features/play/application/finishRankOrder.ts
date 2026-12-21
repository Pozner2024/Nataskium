import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import {
  type PlayRankOrderFinishInput,
  type PlayRankOrderFinishResponse,
  rankOrderCorrectPositions,
  rankOrderKey,
} from '@nataskium/shared/schemas'
import type { PlayRankOrderSource, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishRankOrder(deps: { rankOrder: PlayRankOrderSource }) {
  return async function finishRankOrder(
    shareToken: string,
    input: PlayRankOrderFinishInput,
    context?: PlaySwitchContext,
  ): Promise<PlayRankOrderFinishResponse> {
    const rankOrder = await loadPlayableQuiz(deps.rankOrder, shareToken, context)
    if (input.version !== quizVersion(rankOrder)) throw playVersionConflict()
    if (input.order.length !== rankOrder.items.length) throw playInvalid('Wrong number of items')

    const expectedTexts = rankOrder.items.map((item) => item.text)
    const expectedKeys = new Set(expectedTexts.map(rankOrderKey))
    const submittedKeys = new Set(input.order.map(rankOrderKey))
    if (submittedKeys.size !== expectedKeys.size || [...submittedKeys].some((key) => !expectedKeys.has(key))) {
      throw playInvalid('Submitted order does not match activity items')
    }

    const correctPositions = rankOrderCorrectPositions(expectedTexts, input.order)
    const result = summarizeQuiz(
      correctPositions.map((correct) => (correct ? QUESTION_POINTS : NO_POINTS)),
      rankOrder.gradingScale,
      rankOrder.customGradingScale,
    )
    if (!rankOrder.showAnswers) return { result }
    return { result, review: { correctPositions, correctOrder: expectedTexts } }
  }
}
