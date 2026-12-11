import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import { groupSortKey, type PlayGroupSortFinishInput, type PlayGroupSortFinishResponse } from '@nataskium/shared/schemas'
import type { PlayGroupSortSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishGroupSort(deps: { groupSort: PlayGroupSortSource }) {
  return async function finishGroupSort(
    shareToken: string,
    input: PlayGroupSortFinishInput,
  ): Promise<PlayGroupSortFinishResponse> {
    const groupSort = await loadPlayableQuiz(deps.groupSort, shareToken)
    if (input.version !== quizVersion(groupSort)) throw playVersionConflict()

    const itemGroupIndex = new Map<string, number>()
    groupSort.groups.forEach((group, groupIndex) => {
      for (const item of group.items) {
        itemGroupIndex.set(item, groupIndex)
      }
    })

    if (input.answers.length !== itemGroupIndex.size) throw playInvalid('Wrong number of answers')

    const seenKeys = new Set<string>()
    const review: NonNullable<PlayGroupSortFinishResponse['review']> = []

    for (const answer of input.answers) {
      const correctGroupIndex = itemGroupIndex.get(answer.item)
      if (correctGroupIndex === undefined) throw playInvalid('Unknown item')

      const key = groupSortKey(answer.item)
      if (seenKeys.has(key)) throw playInvalid('Duplicate item')
      seenKeys.add(key)

      if (answer.groupIndex !== null && answer.groupIndex >= groupSort.groups.length) {
        throw playInvalid('Unknown group')
      }

      review.push({
        item: answer.item,
        correct: answer.groupIndex === correctGroupIndex,
        correctGroupIndex,
      })
    }

    const result = summarizeQuiz(
      review.map((entry) => (entry.correct ? QUESTION_POINTS : NO_POINTS)),
      groupSort.gradingScale,
      groupSort.customGradingScale,
    )
    if (!groupSort.showAnswers) return { result }
    return { result, review }
  }
}
