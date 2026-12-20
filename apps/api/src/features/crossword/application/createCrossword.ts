import { type CrosswordInput, MAX_ACTIVITIES_PER_TEACHER } from '@nataskium/shared/schemas'
import { UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { CrosswordRepository, StoredCrossword } from '../types'
import { crosswordLimitReached, unknownGroup } from './crosswordErrors'

export type CreateCrosswordDeps = {
  crossword: CrosswordRepository
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateCrosswordOptions = { isPublic?: boolean; folderId?: string }

export function makeCreateCrossword(deps: CreateCrosswordDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  return async function createCrossword(
    teacherId: string,
    input: CrosswordInput,
    options?: CreateCrosswordOptions,
  ): Promise<StoredCrossword> {
    if ((await deps.crossword.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) {
      throw crosswordLimitReached()
    }
    if (!(await deps.crossword.groupExists(input.group))) {
      throw unknownGroup()
    }
    const isPublic = options?.isPublic ?? !input.hiddenFromLibrary
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await deps.crossword.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, options?.folderId)
      if (created === 'referenceMissing') {
        if (!(await deps.crossword.groupExists(input.group))) throw unknownGroup()
        throw new UnauthorizedError()
      }
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
