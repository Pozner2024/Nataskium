import { extractGapAnswers, isMissingLettersMatch } from '@nataskium/shared/missing-letters'
import {
  anagramKey,
  type PlayComboCheckInput,
  type PlayComboCheckResponse,
  rankOrderCorrectPositions,
} from '@nataskium/shared/schemas'
import { isShortAnswerMatch } from '@nataskium/shared/short-answer'
import { assertNever } from '../../../shared/utils'
import type { PlayComboSource, PlaySwitchContext } from '../types'
import { assertSelectionFits, assertValidRankOrderSubmission, correctIndexes } from './answerValidation'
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
      case 'missingletters': {
        const answer = input.answer as Extract<PlayComboCheckInput['answer'], { kind: 'missingletters' }>
        const correctAnswers = extractGapAnswers(block.item.word, block.item.gaps)
        if (answer.answers.length !== correctAnswers.length) throw playInvalid('Wrong number of gap answers')
        const results = correctAnswers.map((expected, index) => {
          const submitted = answer.answers[index]
          if (submitted === null || submitted === undefined) return false
          return isMissingLettersMatch(submitted, expected)
        })
        return { kind: 'missingletters', results, correctAnswers }
      }
      case 'rankorder': {
        const answer = input.answer as Extract<PlayComboCheckInput['answer'], { kind: 'rankorder' }>
        const expectedTexts = block.content.items.map((item) => item.text)
        assertValidRankOrderSubmission(expectedTexts, answer.order)
        return {
          kind: 'rankorder',
          correctPositions: rankOrderCorrectPositions(expectedTexts, answer.order),
          correctOrder: expectedTexts,
        }
      }
      default:
        return assertNever(block)
    }
  }
}
