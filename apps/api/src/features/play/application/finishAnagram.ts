import { QUESTION_POINTS, summarizeQuiz } from '@nataskium/shared/grading'
import {
  ANAGRAM_ACTIVITY,
  anagramKey,
  type PlayAnagramFinishInput,
  type PlayAnagramFinishResponse,
} from '@nataskium/shared/schemas'
import type { PlayAnagramSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

export function makeFinishAnagram(deps: { anagram: PlayAnagramSource; recordStats?: PlayStatsRecorder }) {
  return async function finishAnagram(shareToken: string, input: PlayAnagramFinishInput, context?: PlaySwitchContext): Promise<PlayAnagramFinishResponse> {
    const anagram = await loadPlayableQuiz(deps.anagram, shareToken, context)
    if (input.version !== quizVersion(anagram)) throw playVersionConflict()
    if (input.answers.length !== anagram.items.length) throw playInvalid('Wrong number of answers')

    const review = anagram.items.map((item, index) => {
      const answer = input.answers[index] ?? null
      return {
        correct: answer !== null && anagramKey(answer) === anagramKey(item.word),
        rightWord: item.word,
      }
    })

    const result = summarizeQuiz(
      review.map((entry) => (entry.correct ? QUESTION_POINTS : NO_POINTS)),
      anagram.gradingScale,
      anagram.customGradingScale,
    )
    if (deps.recordStats && !anagram.isSwitched && anagram.id) {
      await deps.recordStats({
        quizId: anagram.id,
        type: ANAGRAM_ACTIVITY,
        content: anagram.items,
        percent: result.percent,
        itemCorrect: review.map((entry) => entry.correct),
      })
    }
    if (!anagram.showAnswers) return { result }
    return { result, review }
  }
}
