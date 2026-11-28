import { MAX_ACTIVITIES_PER_TEACHER, type FillBlanksInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { randomShareToken } from '../../../shared/utils'
import type { FillBlanksRepository, StoredFillBlanks } from '../types'
import { activityLimitReached, unknownGroup } from './fillBlanksErrors'

const CREATE_ATTEMPTS = 2

export type CreateFillBlanksDeps = {
  fillBlanks: FillBlanksRepository
  generateShareToken?: () => string
}

// По умолчанию задание публикуется в библиотеку (ADR-0002); копия из библиотеки — непубличная (ADR-0005)
export type CreateFillBlanksOptions = { isPublic?: boolean }

export function makeCreateFillBlanks(deps: CreateFillBlanksDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken

  // Внешних ключей два: группа и учитель. Группа на месте — значит, аккаунт удалён при ещё действующем access-токене:
  // тот же 401, что и у requireAuth
  async function referenceMissingError(input: FillBlanksInput): Promise<AppError> {
    if (!(await deps.fillBlanks.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createFillBlanks(
    teacherId: string,
    input: FillBlanksInput,
    options: CreateFillBlanksOptions = {},
  ): Promise<StoredFillBlanks> {
    const isPublic = options.isPublic ?? true
    if (!(await deps.fillBlanks.groupExists(input.group))) throw unknownGroup()
    if ((await deps.fillBlanks.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw activityLimitReached()
    for (let attempt = 1; attempt <= CREATE_ATTEMPTS; attempt++) {
      const activity = await deps.fillBlanks.create(teacherId, input, generateShareToken(), isPublic)
      if (activity === 'referenceMissing') throw await referenceMissingError(input)
      if (activity !== null) return activity
    }
    throw new Error('Could not generate a unique share token')
  }
}
