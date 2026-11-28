import type { FillBlanksInput } from '@nataskium/shared/schemas'
import type { FillBlanksRepository, StoredFillBlanks } from '../types'
import { fillBlanksNotFound, unknownGroup } from './fillBlanksErrors'

export function makeUpdateFillBlanks(deps: { fillBlanks: FillBlanksRepository }) {
  return async function updateFillBlanks(teacherId: string, id: string, input: FillBlanksInput): Promise<StoredFillBlanks> {
    if (!(await deps.fillBlanks.groupExists(input.group))) throw unknownGroup()
    if (!(await deps.fillBlanks.updateOwned(id, teacherId, input))) throw fillBlanksNotFound()

    const activity = await deps.fillBlanks.findOwned(id, teacherId)
    // Удалено между обновлением и чтением
    if (activity === null) throw fillBlanksNotFound()
    return activity
  }
}
