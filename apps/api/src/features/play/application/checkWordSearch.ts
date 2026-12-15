import type {
  PlayWordSearchCheckInput,
  PlayWordSearchCheckResponse,
  PlayWordSearchSegment,
  WordSearchContent,
} from '@nataskium/shared/schemas'
import { wordSearchEndCell } from '@nataskium/shared/word-search'
import type { PlaySwitchContext, PlayWordSearchSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function isSegmentInBounds(content: WordSearchContent, segment: PlayWordSearchSegment): boolean {
  return (
    segment.startRow >= 0 &&
    segment.startRow < content.height &&
    segment.endRow >= 0 &&
    segment.endRow < content.height &&
    segment.startCol >= 0 &&
    segment.startCol < content.width &&
    segment.endCol >= 0 &&
    segment.endCol < content.width
  )
}

// Принимает отрезок в обе стороны (ученик может провести пальцем от конца к началу слова)
export function matchWordSearchSegment(content: WordSearchContent, segment: PlayWordSearchSegment): number {
  for (let index = 0; index < content.words.length; index++) {
    const entry = content.words[index]!
    const end = wordSearchEndCell(entry)
    const forward =
      entry.row === segment.startRow &&
      entry.col === segment.startCol &&
      end.row === segment.endRow &&
      end.col === segment.endCol
    const backward =
      entry.row === segment.endRow &&
      entry.col === segment.endCol &&
      end.row === segment.startRow &&
      end.col === segment.startCol
    if (forward || backward) return index
  }
  return -1
}

export function makeCheckWordSearch(deps: { wordSearch: PlayWordSearchSource }) {
  return async function checkWordSearch(
    shareToken: string,
    input: PlayWordSearchCheckInput,
    context?: PlaySwitchContext,
  ): Promise<PlayWordSearchCheckResponse> {
    const wordSearch = await loadPlayableQuiz(deps.wordSearch, shareToken, context)
    if (input.version !== quizVersion(wordSearch)) throw playVersionConflict()
    if (!isSegmentInBounds(wordSearch.content, input)) throw playInvalid('Segment is out of grid bounds')

    const wordIndex = matchWordSearchSegment(wordSearch.content, input)
    if (wordIndex === -1) return { matched: false }
    return {
      matched: true,
      wordIndex,
      word: wordSearch.content.words[wordIndex]!.word,
    }
  }
}
