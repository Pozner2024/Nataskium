import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { TrueFalseInput } from '@nataskium/shared/schemas'
import type { TrueFalseRepository, StoredTrueFalse } from '../types'
import { trueFalseNotFound, unknownGroup } from './trueFalseErrors'

export function makeUpdateTrueFalse(deps: { trueFalse: TrueFalseRepository }) {
  return async function updateTrueFalse(teacherId: string, id: string, input: TrueFalseInput, expectedRevision?: Date): Promise<StoredTrueFalse> {
    if (!(await deps.trueFalse.groupExists(input.group))) throw unknownGroup()
    return requireActivityUpdate(
      await deps.trueFalse.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.trueFalse.findOwned(id, teacherId),
      trueFalseNotFound,
    )
  }
}
