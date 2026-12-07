import { MAX_ACTIVITIES_PER_TEACHER, type WordSearchInput } from '@nataskium/shared/schemas'
import { UnauthorizedError } from '../../../shared/errors'
import { randomShareToken } from '../../../shared/utils'
import type { StoredWordSearch, WordSearchRepository } from '../types'
import { unknownGroup, wordSearchLimitReached } from './wordSearchErrors'

const MAX_TOKEN_ATTEMPTS = 5

export type CreateWordSearchOptions = { isPublic?: boolean }

export function makeCreateWordSearch(deps: { wordSearch: WordSearchRepository }) {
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
    for (let attempt = 0; attempt < MAX_TOKEN_ATTEMPTS; attempt++) {
      const created = await deps.wordSearch.create(teacherId, input, randomShareToken(), options?.isPublic)
      if (created === 'referenceMissing') {
        if (!(await deps.wordSearch.groupExists(input.group))) throw unknownGroup()
        throw new UnauthorizedError()
      }
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token')
  }
}
