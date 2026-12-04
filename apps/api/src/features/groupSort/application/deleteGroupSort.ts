import type { GroupSortRepository } from '../types'
import { groupSortNotFound } from './groupSortErrors'

export function makeDeleteGroupSort(deps: { groupSort: GroupSortRepository }) {
  return async function deleteGroupSort(teacherId: string, id: string): Promise<void> {
    if (!(await deps.groupSort.softDeleteOwned(id, teacherId))) throw groupSortNotFound()
  }
}
