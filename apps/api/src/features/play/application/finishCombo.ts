import { QUESTION_POINTS, scoreQuestion, summarizeQuiz } from '@nataskium/shared/grading'
import { extractGapAnswers, isMissingLettersMatch } from '@nataskium/shared/missing-letters'
import {
  anagramKey,
  COMBO_ACTIVITY,
  type ComboBlock,
  type PlayComboAnswer,
  type PlayComboFinishInput,
  type PlayComboFinishResponse,
  type PlayComboReviewItem,
  rankOrderCorrectPositions,
} from '@nataskium/shared/schemas'
import { isShortAnswerMatch } from '@nataskium/shared/short-answer'
import { assertNever } from '../../../shared/utils'
import type { PlayComboSource, PlayStatsRecorder, PlaySwitchContext } from '../types'
import { assertSelectionFits, assertValidRankOrderSubmission, correctIndexes } from './answerValidation'
import { loadPlayableQuiz } from './loadPlayableQuiz'
import { playInvalid, playVersionConflict } from './playErrors'
import { quizVersion } from './quizVersion'

const NO_POINTS = 0

// Вес блока = числу его элементов (1 для простых типов, число пропусков для missingletters, число карточек для rankorder)
function evaluateBlock(
  block: ComboBlock,
  answer: PlayComboAnswer | null,
): { points: number[]; allCorrect: boolean; review: PlayComboReviewItem } {
  if (answer !== null && answer.kind !== block.kind) {
    throw playInvalid('Answer kind does not match block kind')
  }

  switch (block.kind) {
    case 'quiz': {
      const correct = correctIndexes(block.question)
      const selected = answer?.kind === 'quiz' ? answer.selected : []
      if (selected.length > 0) assertSelectionFits(block.question, selected)
      const points = selected.length > 0 ? scoreQuestion(selected, correct) : NO_POINTS
      const allCorrect = points === QUESTION_POINTS
      return {
        points: [points],
        allCorrect,
        review: {
          kind: 'quiz',
          correct: allCorrect,
          partial: points > NO_POINTS && points < QUESTION_POINTS,
          correctOptions: correct,
        },
      }
    }
    case 'truefalse': {
      const hit = answer?.kind === 'truefalse' && answer.answer === block.item.answer
      return {
        points: [hit ? QUESTION_POINTS : NO_POINTS],
        allCorrect: hit,
        review: { kind: 'truefalse', correct: hit, rightAnswer: block.item.answer },
      }
    }
    case 'shortanswer': {
      const hit = answer?.kind === 'shortanswer' && isShortAnswerMatch(answer.answer, block.question.answers)
      return {
        points: [hit ? QUESTION_POINTS : NO_POINTS],
        allCorrect: hit,
        review: { kind: 'shortanswer', correct: hit, correctAnswer: block.question.answers[0] ?? '' },
      }
    }
    case 'anagram': {
      const hit = answer?.kind === 'anagram' && anagramKey(answer.word) === anagramKey(block.item.word)
      return {
        points: [hit ? QUESTION_POINTS : NO_POINTS],
        allCorrect: hit,
        review: { kind: 'anagram', correct: hit, rightWord: block.item.word },
      }
    }
    case 'missingletters': {
      const correctAnswers = extractGapAnswers(block.item.word, block.item.gaps)
      if (answer?.kind === 'missingletters' && answer.answers.length !== correctAnswers.length) {
        throw playInvalid('Wrong number of gap answers')
      }
      const results = correctAnswers.map((expected, index) => {
        if (answer?.kind !== 'missingletters') return false
        const submitted = answer.answers[index]
        if (submitted === null || submitted === undefined) return false
        return isMissingLettersMatch(submitted, expected)
      })
      const allCorrect = results.every(Boolean)
      return {
        points: results.map((hit) => (hit ? QUESTION_POINTS : NO_POINTS)),
        allCorrect,
        review: { kind: 'missingletters', correct: allCorrect, results, correctAnswers },
      }
    }
    case 'rankorder': {
      const expectedTexts = block.content.items.map((item) => item.text)
      let correctPositions: boolean[]
      if (answer?.kind === 'rankorder') {
        assertValidRankOrderSubmission(expectedTexts, answer.order)
        correctPositions = rankOrderCorrectPositions(expectedTexts, answer.order)
      } else {
        correctPositions = expectedTexts.map(() => false)
      }
      const allCorrect = correctPositions.every(Boolean)
      return {
        points: correctPositions.map((hit) => (hit ? QUESTION_POINTS : NO_POINTS)),
        allCorrect,
        review: { kind: 'rankorder', correct: allCorrect, correctPositions, correctOrder: expectedTexts },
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
      evaluated.flatMap((item) => item.points),
      activity.gradingScale,
      activity.customGradingScale,
    )
    if (deps.recordStats && !activity.isSwitched && activity.id) {
      await deps.recordStats({
        quizId: activity.id,
        type: COMBO_ACTIVITY,
        content: activity.blocks,
        percent: result.percent,
        itemCorrect: evaluated.map((item) => item.allCorrect),
      })
    }
    if (!activity.showAnswers) return { result }
    return { result, review: evaluated.map((item) => item.review) }
  }
}
