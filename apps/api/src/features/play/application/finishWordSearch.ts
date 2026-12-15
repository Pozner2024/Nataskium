import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import {
  WORD_SEARCH_ACTIVITY,
  type PlayWordSearchFinishInput,
  type PlayWordSearchFinishResponse,
} from '@nataskium/shared/schemas'
import type { PlayStatsRecorder, PlaySwitchContext, PlayWordSearchSource } from '../types'
import { isSegmentInBounds, matchWordSearchSegment } from './checkWordSearch'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishWordSearch(deps: { wordSearch: PlayWordSearchSource; recordStats?: PlayStatsRecorder }) {
  return async function finishWordSearch(
    shareToken: string,
    input: PlayWordSearchFinishInput,
    context?: PlaySwitchContext,
  ): Promise<PlayWordSearchFinishResponse> {
    const wordSearch = await loadPlayableQuiz(deps.wordSearch, shareToken, context)
    if (input.version !== quizVersion(wordSearch)) throw playVersionConflict()

    const foundIndexes = new Set<number>()
    for (const segment of input.found) {
      if (!isSegmentInBounds(wordSearch.content, segment)) {
        throw playInvalid('Segment is out of grid bounds')
      }
      const matchedIndex = matchWordSearchSegment(wordSearch.content, segment)
      if (matchedIndex !== -1) foundIndexes.add(matchedIndex)
    }

    const review = wordSearch.content.words.map((entry, index) => ({
      word: entry.word,
      found: foundIndexes.has(index),
      row: entry.row,
      col: entry.col,
      direction: entry.direction,
    }))

    const result = summarizeQuiz(
      review.map((entry) => (entry.found ? QUESTION_POINTS : NO_POINTS)),
      wordSearch.gradingScale,
      wordSearch.customGradingScale,
    )
    if (deps.recordStats && !wordSearch.isSwitched && wordSearch.id) {
      await deps.recordStats({
        quizId: wordSearch.id,
        type: WORD_SEARCH_ACTIVITY,
        content: wordSearch.content,
        percent: result.percent,
        itemCorrect: review.map((entry) => entry.found),
      })
    }
    if (!wordSearch.showAnswers) return { result }
    return { result, review }
  }
}
