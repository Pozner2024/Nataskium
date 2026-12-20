import { MAX_ACTIVITIES_PER_TEACHER, type GroupSortInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { GroupSortRepository, StoredGroupSort } from '../types'
import { activityLimitReached, unknownGroup } from './groupSortErrors'

export type CreateGroupSortDeps = {
  groupSort: GroupSortRepository
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateGroupSortOptions = { isPublic?: boolean; folderId?: string }

export function makeCreateGroupSort(deps: CreateGroupSortDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function referenceMissingError(input: GroupSortInput): Promise<AppError> {
    if (!(await deps.groupSort.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createGroupSort(
    teacherId: string,
    input: GroupSortInput,
    options: CreateGroupSortOptions = {},
  ): Promise<StoredGroupSort> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    if (!(await deps.groupSort.groupExists(input.group))) throw unknownGroup()
    if ((await deps.groupSort.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw activityLimitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const activity = await deps.groupSort.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, options?.folderId)
      if (activity === 'referenceMissing') throw await referenceMissingError(input)
      if (activity !== null) return activity
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
