import { extractGapAnswers, isMissingLettersMatch } from '@nataskium/shared/missing-letters'
import type { PlayMissingLettersCheckInput, PlayMissingLettersCheckResponse } from '@nataskium/shared/schemas'
import type { PlayMissingLettersSource } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playQuizNotFound, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckMissingLetters(deps: { missingLetters: PlayMissingLettersSource }) {
  return async function checkMissingLetters(
    shareToken: string,
    input: PlayMissingLettersCheckInput,
  ): Promise<PlayMissingLettersCheckResponse> {
    const activity = await loadPlayableQuiz(deps.missingLetters, shareToken)
    if (!activity.showAnswers || activity.content.format !== 'words') throw playQuizNotFound()
    if (input.version !== quizVersion(activity)) throw playVersionConflict()

    const item = activity.content.items[input.itemIndex]
    if (item === undefined) throw playInvalid('Item index out of range')
    if (input.answers.length !== item.gaps.length) throw playInvalid('Wrong number of answers')

    const correctAnswers = extractGapAnswers(item.word, item.gaps)
    const results = correctAnswers.map((expected, index) =>
      isMissingLettersMatch(input.answers[index] ?? '', expected),
    )
    return { results, correctAnswers }
  }
}
