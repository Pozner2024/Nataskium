import { MAX_ACTIVITIES_PER_TEACHER, type GroupSortInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { randomShareToken } from '../../../shared/utils'
import type { GroupSortRepository, StoredGroupSort } from '../types'
import { activityLimitReached, unknownGroup } from './groupSortErrors'

const CREATE_ATTEMPTS = 2

export type CreateGroupSortDeps = {
  groupSort: GroupSortRepository
  generateShareToken?: () => string
}

export type CreateGroupSortOptions = { isPublic?: boolean }

export function makeCreateGroupSort(deps: CreateGroupSortDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken

  async function referenceMissingError(input: GroupSortInput): Promise<AppError> {
    if (!(await deps.groupSort.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createGroupSort(
    teacherId: string,
    input: GroupSortInput,
    options: CreateGroupSortOptions = {},
  ): Promise<StoredGroupSort> {
    const isPublic = options.isPublic ?? true
    if (!(await deps.groupSort.groupExists(input.group))) throw unknownGroup()
    if ((await deps.groupSort.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw activityLimitReached()
    for (let attempt = 1; attempt <= CREATE_ATTEMPTS; attempt++) {
      const activity = await deps.groupSort.create(teacherId, input, generateShareToken(), isPublic)
      if (activity === 'referenceMissing') throw await referenceMissingError(input)
      if (activity !== null) return activity
    }
    throw new Error('Could not generate a unique share token')
  }
}
