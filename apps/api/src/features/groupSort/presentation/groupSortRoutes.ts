import { type GroupSortInput, type GroupSortResponse, groupSortInputSchema } from '@nataskium/shared/schemas'
import { type ActivityRouterAccess, activityResponseBase, makeActivityRouter } from '../../../shared/presentation'
import { groupSortErrors } from '../application/groupSortUseCases'
import type { StoredGroupSort } from '../types'

export const GROUP_SORT_ROUTES_BASE_PATH = '/api/group-sort'

export type GroupSortRouterDeps = ActivityRouterAccess & {
  getGroupSort: (teacherId: string, id: string) => Promise<StoredGroupSort>
  createGroupSort: (teacherId: string, input: GroupSortInput) => Promise<StoredGroupSort>
  updateGroupSort: (teacherId: string, id: string, input: GroupSortInput, expectedRevision?: Date) => Promise<StoredGroupSort>
  deleteGroupSort: (teacherId: string, id: string) => Promise<void>
}

function toGroupSortResponse(activity: StoredGroupSort): GroupSortResponse {
  return {
    ...activityResponseBase(activity),
    groups: activity.groups.map(({ name, items }) => ({ name, items })),
  }
}

export function makeGroupSortRouter({ getGroupSort, createGroupSort, updateGroupSort, deleteGroupSort, ...access }: GroupSortRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getGroupSort,
    create: createGroupSort,
    update: updateGroupSort,
    remove: deleteGroupSort,
    inputSchema: groupSortInputSchema,
    notFound: groupSortErrors.notFound,
    toResponse: toGroupSortResponse,
  })
}
