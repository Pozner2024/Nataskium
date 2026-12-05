import { crosswordKey } from '@nataskium/shared/crossword'
import type { PlayCrosswordCheckInput, PlayCrosswordCheckResponse } from '@nataskium/shared/schemas'
import type { PlayCrosswordSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckCrossword(deps: { crossword: PlayCrosswordSource }) {
  return async function checkCrossword(
    shareToken: string,
    input: PlayCrosswordCheckInput,
  ): Promise<PlayCrosswordCheckResponse> {
    const crossword = await loadPlayableQuiz(deps.crossword, shareToken)
    if (input.version !== quizVersion(crossword)) throw playVersionConflict()
    const item = crossword.content.words[input.wordIndex]
    if (item === undefined) throw playInvalid('Invalid word index')
    return {
      correct: crosswordKey(input.answer) === crosswordKey(item.word),
    }
  }
}
