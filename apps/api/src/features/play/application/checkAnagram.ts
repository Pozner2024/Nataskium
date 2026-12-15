import { anagramKey, type PlayAnagramCheckInput, type PlayAnagramCheckResponse } from '@nataskium/shared/schemas'
import type { PlayAnagramSource, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playQuizNotFound, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckAnagram(deps: { anagram: PlayAnagramSource }) {
  return async function checkAnagram(shareToken: string, input: PlayAnagramCheckInput, context?: PlaySwitchContext): Promise<PlayAnagramCheckResponse> {
    const anagram = await loadPlayableQuiz(deps.anagram, shareToken, context)
    if (!anagram.showAnswers) throw playQuizNotFound()
    if (input.version !== quizVersion(anagram)) throw playVersionConflict()
    const item = anagram.items[input.index]
    if (item === undefined) throw playInvalid('Invalid word index')
    return {
      correct: anagramKey(input.answer) === anagramKey(item.word),
      rightWord: item.word,
    }
  }
}
