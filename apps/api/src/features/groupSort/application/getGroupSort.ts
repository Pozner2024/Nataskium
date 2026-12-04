import type { GroupSortRepository, StoredGroupSort } from '../types'
import { groupSortNotFound } from './groupSortErrors'

export function makeGetGroupSort(deps: { groupSort: GroupSortRepository }) {
  return async function getGroupSort(teacherId: string, id: string): Promise<StoredGroupSort> {
    const activity = await deps.groupSort.findOwned(id, teacherId)
    if (activity === null) throw groupSortNotFound()
    return activity
  }
}
