import {
  type PlayRankOrderCheckInput,
  type PlayRankOrderCheckResponse,
  rankOrderCorrectPositions,
  rankOrderKey,
} from '@nataskium/shared/schemas'
import type { PlayRankOrderSource, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playQuizNotFound, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckRankOrder(deps: { rankOrder: PlayRankOrderSource }) {
  return async function checkRankOrder(
    shareToken: string,
    input: PlayRankOrderCheckInput,
    context?: PlaySwitchContext,
  ): Promise<PlayRankOrderCheckResponse> {
    const rankOrder = await loadPlayableQuiz(deps.rankOrder, shareToken, context)
    // Практика только без оценки и с показом ответов; иначе повторные проверки позволили бы подобрать порядок
    if (rankOrder.gradingScale !== null || !rankOrder.showAnswers) throw playQuizNotFound()
    if (input.version !== quizVersion(rankOrder)) throw playVersionConflict()
    if (input.order.length !== rankOrder.items.length) throw playInvalid('Wrong number of items')

    const expectedKeys = rankOrder.items.map((item) => rankOrderKey(item.text))
    const expectedSet = new Set(expectedKeys)
    const submittedKeys = input.order.map((text) => rankOrderKey(text))
    const submittedSet = new Set(submittedKeys)

    if (submittedSet.size !== expectedSet.size || submittedKeys.some((key) => !expectedSet.has(key))) {
      throw playInvalid('Submitted order does not match activity items')
    }

    const correctPositions = rankOrderCorrectPositions(
      rankOrder.items.map((item) => item.text),
      input.order,
    )
    return {
      correctPositions,
      allCorrect: correctPositions.every(Boolean),
    }
  }
}
