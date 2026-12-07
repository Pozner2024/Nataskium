import type { ShortAnswerRepository, StoredShortAnswer } from '../types'
import { shortAnswerNotFound } from './shortAnswerErrors'

export function makeGetShortAnswer(deps: { shortAnswer: ShortAnswerRepository }) {
  return async function getShortAnswer(teacherId: string, id: string): Promise<StoredShortAnswer> {
    const activity = await deps.shortAnswer.findOwned(id, teacherId)
    if (activity === null) throw shortAnswerNotFound()
    return activity
  }
}
