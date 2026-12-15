import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import {
  GROUP_SORT_ACTIVITY,
  groupSortKey,
  type PlayGroupSortFinishInput,
  type PlayGroupSortFinishResponse,
} from '@nataskium/shared/schemas'
import type { PlayGroupSortSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishGroupSort(deps: { groupSort: PlayGroupSortSource; recordStats?: PlayStatsRecorder }) {
  return async function finishGroupSort(
    shareToken: string,
    input: PlayGroupSortFinishInput,
    context?: PlaySwitchContext,
  ): Promise<PlayGroupSortFinishResponse> {
    const groupSort = await loadPlayableQuiz(deps.groupSort, shareToken, context)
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
    const correctByItem = new Map<string, boolean>()

    for (const answer of input.answers) {
      const correctGroupIndex = itemGroupIndex.get(answer.item)
      if (correctGroupIndex === undefined) throw playInvalid('Unknown item')

      const key = groupSortKey(answer.item)
      if (seenKeys.has(key)) throw playInvalid('Duplicate item')
      seenKeys.add(key)

      if (answer.groupIndex !== null && answer.groupIndex >= groupSort.groups.length) {
        throw playInvalid('Unknown group')
      }

      const correct = answer.groupIndex === correctGroupIndex
      correctByItem.set(answer.item, correct)
      review.push({
        item: answer.item,
        correct,
        correctGroupIndex,
      })
    }

    const result = summarizeQuiz(
      review.map((entry) => (entry.correct ? QUESTION_POINTS : NO_POINTS)),
      groupSort.gradingScale,
      groupSort.customGradingScale,
    )
    if (deps.recordStats && !groupSort.isSwitched && groupSort.id) {
      // Маппим ответы в канонический порядок groups.flatMap(g => g.items), так как ученик шлёт их перемешанными
      const canonicalCorrect = groupSort.groups.flatMap((group) =>
        group.items.map((item) => correctByItem.get(item) ?? false),
      )
      await deps.recordStats({
        quizId: groupSort.id,
        type: GROUP_SORT_ACTIVITY,
        content: groupSort.groups,
        percent: result.percent,
        itemCorrect: canonicalCorrect,
      })
    }
    if (!groupSort.showAnswers) return { result }
    return { result, review }
  }
}
