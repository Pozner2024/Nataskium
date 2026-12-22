import { rankOrderKey } from '@nataskium/shared/schemas'
import type { PlayableQuiz } from '../types'
import { playInvalid } from './playErrors'

type Question = PlayableQuiz['questions'][number]

export function correctIndexes(question: Question): number[] {
  return question.options.flatMap((option, index) => (option.isCorrect ? [index] : []))
}

// Уникальность и диапазон 0…5 уже проверила схема; здесь — соответствие конкретному вопросу
export function assertSelectionFits(question: Question, selected: readonly number[]): void {
  if (selected.length !== correctIndexes(question).length) throw playInvalid('Wrong number of selected options')
  if (selected.some((index) => index >= question.options.length)) throw playInvalid('Option index out of range')
}

export function assertValidRankOrderSubmission(expectedTexts: readonly string[], submitted: readonly string[]): void {
  if (submitted.length !== expectedTexts.length) throw playInvalid('Wrong number of rank order items')
  const expectedKeys = new Set(expectedTexts.map(rankOrderKey))
  const submittedKeys = new Set(submitted.map(rankOrderKey))
  if (submittedKeys.size !== expectedKeys.size || [...submittedKeys].some((key) => !expectedKeys.has(key))) {
    throw playInvalid('Submitted order does not match block items')
  }
}
