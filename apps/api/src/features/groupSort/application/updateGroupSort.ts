import type { GroupSortInput } from '@nataskium/shared/schemas'
import type { GroupSortRepository, StoredGroupSort } from '../types'
import { groupSortNotFound, unknownGroup } from './groupSortErrors'

export function makeUpdateGroupSort(deps: { groupSort: GroupSortRepository }) {
  return async function updateGroupSort(teacherId: string, id: string, input: GroupSortInput): Promise<StoredGroupSort> {
    if (!(await deps.groupSort.groupExists(input.group))) throw unknownGroup()
    if (!(await deps.groupSort.updateOwned(id, teacherId, input))) throw groupSortNotFound()

    const activity = await deps.groupSort.findOwned(id, teacherId)
    if (activity === null) throw groupSortNotFound()
    return activity
  }
}
