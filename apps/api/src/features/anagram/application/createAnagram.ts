import { MAX_ACTIVITIES_PER_TEACHER, type AnagramInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { randomShareToken } from '../../../shared/utils'
import type { AnagramRepository, StoredAnagram } from '../types'
import { activityLimitReached, unknownGroup } from './anagramErrors'

const CREATE_ATTEMPTS = 2

export type CreateAnagramDeps = {
  anagram: AnagramRepository
  generateShareToken?: () => string
}

export type CreateAnagramOptions = { isPublic?: boolean }

export function makeCreateAnagram(deps: CreateAnagramDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken

  async function referenceMissingError(input: AnagramInput): Promise<AppError> {
    if (!(await deps.anagram.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createAnagram(
    teacherId: string,
    input: AnagramInput,
    options: CreateAnagramOptions = {},
  ): Promise<StoredAnagram> {
    const isPublic = options.isPublic ?? true
    if (!(await deps.anagram.groupExists(input.group))) throw unknownGroup()
    if ((await deps.anagram.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw activityLimitReached()
    for (let attempt = 1; attempt <= CREATE_ATTEMPTS; attempt++) {
      const activity = await deps.anagram.create(teacherId, input, generateShareToken(), isPublic)
      if (activity === 'referenceMissing') throw await referenceMissingError(input)
      if (activity !== null) return activity
    }
    throw new Error('Could not generate a unique share token')
  }
}
