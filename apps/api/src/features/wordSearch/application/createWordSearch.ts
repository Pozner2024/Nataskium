import { MAX_ACTIVITIES_PER_TEACHER, type WordSearchInput } from '@nataskium/shared/schemas'
import { UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { StoredWordSearch, WordSearchRepository } from '../types'
import { unknownGroup, wordSearchLimitReached } from './wordSearchErrors'

export type CreateWordSearchDeps = {
  wordSearch: WordSearchRepository
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateWordSearchOptions = { isPublic?: boolean; folderId?: string }

export function makeCreateWordSearch(deps: CreateWordSearchDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  return async function createWordSearch(
    teacherId: string,
    input: WordSearchInput,
    options?: CreateWordSearchOptions,
  ): Promise<StoredWordSearch> {
    if ((await deps.wordSearch.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) {
      throw wordSearchLimitReached()
    }
    if (!(await deps.wordSearch.groupExists(input.group))) {
      throw unknownGroup()
    }
    const isPublic = options?.isPublic ?? !input.hiddenFromLibrary
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await deps.wordSearch.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, options?.folderId)
      if (created === 'referenceMissing') {
        if (!(await deps.wordSearch.groupExists(input.group))) throw unknownGroup()
        throw new UnauthorizedError()
      }
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
