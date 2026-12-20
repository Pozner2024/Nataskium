import { MAX_ACTIVITIES_PER_TEACHER, type MissingLettersInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { MissingLettersWriteDeps, StoredMissingLetters } from '../types'
import { missingLettersLimitReached, unknownGroup } from './missingLettersErrors'
import { collectImageIds, syncMissingLettersImages } from './missingLettersImages'

export type CreateMissingLettersDeps = MissingLettersWriteDeps & {
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateMissingLettersOptions = { isPublic?: boolean; folderId?: string }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreateMissingLetters(deps: CreateMissingLettersDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function createOnce(
    teacherId: string,
    input: MissingLettersInput,
    imageIds: string[],
    isPublic: boolean,
    codeLength: number,
    folderId?: string,
  ): Promise<StoredMissingLetters | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ missingLetters, images }) => {
        const created = await missingLetters.create(
          teacherId,
          input,
          generateShareToken(),
          generateJoinCode(codeLength),
          isPublic,
          folderId,
        )
        if (created === null) throw new ShareTokenTaken()
        if (created === 'referenceMissing') throw new ReferenceMissing()
        await syncMissingLettersImages(images, created.id, teacherId, imageIds)
        return created
      })
    } catch (error) {
      if (error instanceof ShareTokenTaken) return null
      if (error instanceof ReferenceMissing) return 'referenceMissing'
      throw error
    }
  }

  async function referenceMissingError(input: MissingLettersInput): Promise<AppError> {
    if (!(await deps.missingLetters.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createMissingLetters(
    teacherId: string,
    input: MissingLettersInput,
    options: CreateMissingLettersOptions = {},
  ): Promise<StoredMissingLetters> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.missingLetters.groupExists(input.group))) throw unknownGroup()
    if ((await deps.missingLetters.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) {
      throw missingLettersLimitReached()
    }
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await createOnce(teacherId, input, imageIds, isPublic, codeLength, options.folderId)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
