import { MAX_ACTIVITIES_PER_TEACHER, type FlipPairsInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { FlipPairsWriteDeps, StoredFlipPairs } from '../types'
import { flipPairsLimitReached, unknownGroup } from './flipPairsErrors'
import { collectImageIds, syncFlipPairsImages } from './flipPairsImages'

export type CreateFlipPairsDeps = FlipPairsWriteDeps & {
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateFlipPairsOptions = { isPublic?: boolean; folderId?: string }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreateFlipPairs(deps: CreateFlipPairsDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function createOnce(
    teacherId: string,
    input: FlipPairsInput,
    imageIds: string[],
    isPublic: boolean,
    codeLength: number,
    folderId?: string,
  ): Promise<StoredFlipPairs | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ flipPairs, images }) => {
        const created = await flipPairs.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic, folderId)
        if (created === null) throw new ShareTokenTaken()
        if (created === 'referenceMissing') throw new ReferenceMissing()
        await syncFlipPairsImages(images, created.id, teacherId, imageIds)
        return created
      })
    } catch (error) {
      if (error instanceof ShareTokenTaken) return null
      if (error instanceof ReferenceMissing) return 'referenceMissing'
      throw error
    }
  }

  async function referenceMissingError(input: FlipPairsInput): Promise<AppError> {
    if (!(await deps.flipPairs.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createFlipPairs(
    teacherId: string,
    input: FlipPairsInput,
    options: CreateFlipPairsOptions = {},
  ): Promise<StoredFlipPairs> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.flipPairs.groupExists(input.group))) throw unknownGroup()
    if ((await deps.flipPairs.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw flipPairsLimitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await createOnce(teacherId, input, imageIds, isPublic, codeLength, options.folderId)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
