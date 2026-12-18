import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { FillBlanksInput } from '@nataskium/shared/schemas'
import type { FillBlanksRepository, StoredFillBlanks } from '../types'
import { fillBlanksNotFound, unknownGroup } from './fillBlanksErrors'

export function makeUpdateFillBlanks(deps: { fillBlanks: FillBlanksRepository }) {
  return async function updateFillBlanks(teacherId: string, id: string, input: FillBlanksInput, expectedRevision?: Date): Promise<StoredFillBlanks> {
    if (!(await deps.fillBlanks.groupExists(input.group))) throw unknownGroup()
    return requireActivityUpdate(
      await deps.fillBlanks.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.fillBlanks.findOwned(id, teacherId),
      fillBlanksNotFound,
    )
  }
}
