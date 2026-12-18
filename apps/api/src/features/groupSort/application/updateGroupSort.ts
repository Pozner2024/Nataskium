import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { GroupSortInput } from '@nataskium/shared/schemas'
import type { GroupSortRepository, StoredGroupSort } from '../types'
import { groupSortNotFound, unknownGroup } from './groupSortErrors'

export function makeUpdateGroupSort(deps: { groupSort: GroupSortRepository }) {
  return async function updateGroupSort(teacherId: string, id: string, input: GroupSortInput, expectedRevision?: Date): Promise<StoredGroupSort> {
    if (!(await deps.groupSort.groupExists(input.group))) throw unknownGroup()
    return requireActivityUpdate(
      await deps.groupSort.updateOwned(id, teacherId, input, expectedRevision),
      expectedRevision,
      () => deps.groupSort.findOwned(id, teacherId),
      groupSortNotFound,
    )
  }
}
