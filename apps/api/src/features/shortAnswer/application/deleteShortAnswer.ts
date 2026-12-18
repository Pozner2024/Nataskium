import type { ShortAnswerWriteDeps } from '../types'
import { shortAnswerNotFound } from './shortAnswerErrors'

export function makeDeleteShortAnswer(deps: Omit<ShortAnswerWriteDeps, 'shortAnswer'>) {
  return async function deleteShortAnswer(teacherId: string, id: string): Promise<void> {
    await deps.transaction(async ({ shortAnswer }) => {
      if (!(await shortAnswer.softDeleteOwned(id, teacherId))) throw shortAnswerNotFound()
    })
  }
}
