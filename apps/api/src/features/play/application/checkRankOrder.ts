import {
  type PlayRankOrderCheckInput,
  type PlayRankOrderCheckResponse,
  rankOrderKey,
} from '@nataskium/shared/schemas'
import type { PlayRankOrderSource, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckRankOrder(deps: { rankOrder: PlayRankOrderSource }) {
  return async function checkRankOrder(
    shareToken: string,
    input: PlayRankOrderCheckInput,
    context?: PlaySwitchContext,
  ): Promise<PlayRankOrderCheckResponse> {
    const rankOrder = await loadPlayableQuiz(deps.rankOrder, shareToken, context)
    if (input.version !== quizVersion(rankOrder)) throw playVersionConflict()
    if (input.order.length !== rankOrder.items.length) throw playInvalid('Wrong number of items')

    const expectedKeys = rankOrder.items.map((item) => rankOrderKey(item.text))
    const expectedSet = new Set(expectedKeys)
    const submittedKeys = input.order.map((text) => rankOrderKey(text))
    const submittedSet = new Set(submittedKeys)

    if (submittedSet.size !== expectedSet.size || submittedKeys.some((key) => !expectedSet.has(key))) {
      throw playInvalid('Submitted order does not match activity items')
    }

    const correctPositions = expectedKeys.map((expectedKey, index) => submittedKeys[index] === expectedKey)
    return {
      correctPositions,
      allCorrect: correctPositions.every(Boolean),
    }
  }
}
