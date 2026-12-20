import { MAX_ACTIVITIES_PER_TEACHER, type ShortAnswerInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { ShortAnswerWriteDeps, StoredShortAnswer } from '../types'
import { shortAnswerLimitReached, unknownGroup } from './shortAnswerErrors'
import { collectImageIds, syncShortAnswerImages } from './shortAnswerImages'

export type CreateShortAnswerDeps = ShortAnswerWriteDeps & {
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateShortAnswerOptions = { isPublic?: boolean; folderId?: string }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreateShortAnswer(deps: CreateShortAnswerDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function createOnce(
    teacherId: string,
    input: ShortAnswerInput,
    imageIds: string[],
    isPublic: boolean,
    codeLength: number,
    folderId?: string,
  ): Promise<StoredShortAnswer | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ shortAnswer, images }) => {
        const created = await shortAnswer.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, folderId)
        if (created === null) throw new ShareTokenTaken()
        if (created === 'referenceMissing') throw new ReferenceMissing()
        await syncShortAnswerImages(images, created.id, teacherId, imageIds)
        return created
      })
    } catch (error) {
      if (error instanceof ShareTokenTaken) return null
      if (error instanceof ReferenceMissing) return 'referenceMissing'
      throw error
    }
  }

  async function referenceMissingError(input: ShortAnswerInput): Promise<AppError> {
    if (!(await deps.shortAnswer.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createShortAnswer(
    teacherId: string,
    input: ShortAnswerInput,
    options: CreateShortAnswerOptions = {},
  ): Promise<StoredShortAnswer> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.shortAnswer.groupExists(input.group))) throw unknownGroup()
    if ((await deps.shortAnswer.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw shortAnswerLimitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await createOnce(teacherId, input, imageIds, isPublic, codeLength, options.folderId)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
