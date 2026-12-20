import { MAX_ACTIVITIES_PER_TEACHER, type AnagramInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { AnagramRepository, StoredAnagram } from '../types'
import { activityLimitReached, unknownGroup } from './anagramErrors'

export type CreateAnagramDeps = {
  anagram: AnagramRepository
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateAnagramOptions = { isPublic?: boolean; folderId?: string }

export function makeCreateAnagram(deps: CreateAnagramDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function referenceMissingError(input: AnagramInput): Promise<AppError> {
    if (!(await deps.anagram.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createAnagram(
    teacherId: string,
    input: AnagramInput,
    options: CreateAnagramOptions = {},
  ): Promise<StoredAnagram> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    if (!(await deps.anagram.groupExists(input.group))) throw unknownGroup()
    if ((await deps.anagram.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw activityLimitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const activity = await deps.anagram.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, options?.folderId)
      if (activity === 'referenceMissing') throw await referenceMissingError(input)
      if (activity !== null) return activity
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
