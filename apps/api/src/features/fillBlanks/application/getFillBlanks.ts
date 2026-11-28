import type { FillBlanksRepository, StoredFillBlanks } from '../types'
import { fillBlanksNotFound } from './fillBlanksErrors'

export function makeGetFillBlanks(deps: { fillBlanks: FillBlanksRepository }) {
  return async function getFillBlanks(teacherId: string, id: string): Promise<StoredFillBlanks> {
    const activity = await deps.fillBlanks.findOwned(id, teacherId)
    if (activity === null) throw fillBlanksNotFound()
    return activity
  }
}
