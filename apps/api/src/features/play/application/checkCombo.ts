import { anagramKey, type PlayComboCheckInput, type PlayComboCheckResponse } from '@nataskium/shared/schemas'
import { isShortAnswerMatch } from '@nataskium/shared/short-answer'
import { assertNever } from '../../../shared/utils'
import type { PlayComboSource, PlaySwitchContext } from '../types'
import { assertSelectionFits, correctIndexes } from './answerValidation'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playQuizNotFound, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

export function makeCheckCombo(deps: { combo: PlayComboSource }) {
  return async function checkCombo(shareToken: string, input: PlayComboCheckInput, context?: PlaySwitchContext): Promise<PlayComboCheckResponse> {
    const activity = await loadPlayableQuiz(deps.combo, shareToken, context)
    if (!activity.showAnswers) throw playQuizNotFound()
    if (input.version !== quizVersion(activity)) throw playVersionConflict()

    const block = activity.blocks[input.blockIndex]
    if (block === undefined) throw playInvalid('Block index out of range')
    if (block.kind !== input.answer.kind) throw playInvalid('Answer kind does not match block kind')

    switch (block.kind) {
      case 'quiz': {
        const answer = input.answer as Extract<PlayComboCheckInput['answer'], { kind: 'quiz' }>
        assertSelectionFits(block.question, answer.selected)
        return { kind: 'quiz', correct: correctIndexes(block.question) }
      }
      case 'truefalse': {
        const answer = input.answer as Extract<PlayComboCheckInput['answer'], { kind: 'truefalse' }>
        return { kind: 'truefalse', correct: answer.answer === block.item.answer }
      }
      case 'shortanswer': {
        const answer = input.answer as Extract<PlayComboCheckInput['answer'], { kind: 'shortanswer' }>
        return {
          kind: 'shortanswer',
          correct: isShortAnswerMatch(answer.answer, block.question.answers),
          correctAnswer: block.question.answers[0] ?? '',
        }
      }
      case 'anagram': {
        const answer = input.answer as Extract<PlayComboCheckInput['answer'], { kind: 'anagram' }>
        return {
          kind: 'anagram',
          correct: anagramKey(answer.word) === anagramKey(block.item.word),
          rightWord: block.item.word,
        }
      }
      default:
        return assertNever(block)
    }
  }
}
