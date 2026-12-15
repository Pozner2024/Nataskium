import { QUESTION_POINTS, scoreQuestion, summarizeQuiz } from '@nataskium/shared/grading'
import {
  anagramKey,
  COMBO_ACTIVITY,
  type ComboBlock,
  type PlayComboAnswer,
  type PlayComboFinishInput,
  type PlayComboFinishResponse,
  type PlayComboReviewItem,
} from '@nataskium/shared/schemas'
import { isShortAnswerMatch } from '@nataskium/shared/short-answer'
import { assertNever } from '../../../shared/utils'
import type { PlayComboSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { assertSelectionFits, correctIndexes } from './answerValidation'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

function evaluateBlock(
  block: ComboBlock,
  answer: PlayComboAnswer | null,
): { points: number; review: PlayComboReviewItem } {
  if (answer !== null && answer.kind !== block.kind) {
    throw playInvalid('Answer kind does not match block kind')
  }

  switch (block.kind) {
    case 'quiz': {
      const correct = correctIndexes(block.question)
      const selected = answer?.kind === 'quiz' ? answer.selected : []
      if (selected.length > 0) assertSelectionFits(block.question, selected)
      const points = selected.length > 0 ? scoreQuestion(selected, correct) : NO_POINTS
      return {
        points,
        review: {
          kind: 'quiz',
          correct: points === QUESTION_POINTS,
          partial: points > NO_POINTS && points < QUESTION_POINTS,
          correctOptions: correct,
        },
      }
    }
    case 'truefalse': {
      const hit = answer?.kind === 'truefalse' && answer.answer === block.item.answer
      return {
        points: hit ? QUESTION_POINTS : NO_POINTS,
        review: { kind: 'truefalse', correct: hit, rightAnswer: block.item.answer },
      }
    }
    case 'shortanswer': {
      const hit = answer?.kind === 'shortanswer' && isShortAnswerMatch(answer.answer, block.question.answers)
      return {
        points: hit ? QUESTION_POINTS : NO_POINTS,
        review: { kind: 'shortanswer', correct: hit, correctAnswer: block.question.answers[0] ?? '' },
      }
    }
    case 'anagram': {
      const hit = answer?.kind === 'anagram' && anagramKey(answer.word) === anagramKey(block.item.word)
      return {
        points: hit ? QUESTION_POINTS : NO_POINTS,
        review: { kind: 'anagram', correct: hit, rightWord: block.item.word },
      }
    }
    default:
      return assertNever(block)
  }
}

export function makeFinishCombo(deps: { combo: PlayComboSource; recordStats?: PlayStatsRecorder }) {
  return async function finishCombo(shareToken: string, input: PlayComboFinishInput, context?: PlaySwitchContext): Promise<PlayComboFinishResponse> {
    const activity = await loadPlayableQuiz(deps.combo, shareToken, context)
    if (input.version !== quizVersion(activity)) throw playVersionConflict()
    if (input.answers.length !== activity.blocks.length) throw playInvalid('Wrong number of answers')

    const evaluated = activity.blocks.map((block, index) => evaluateBlock(block, input.answers[index] ?? null))
    const result = summarizeQuiz(
      evaluated.map((item) => item.points),
      activity.gradingScale,
      activity.customGradingScale,
    )
    if (deps.recordStats && !activity.isSwitched && activity.id) {
      await deps.recordStats({
        quizId: activity.id,
        type: COMBO_ACTIVITY,
        content: activity.blocks,
        percent: result.percent,
        itemCorrect: evaluated.map((item) => item.points === QUESTION_POINTS),
      })
    }
    if (!activity.showAnswers) return { result }
    return { result, review: evaluated.map((item) => item.review) }
  }
}
