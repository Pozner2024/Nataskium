import { MAX_ACTIVITIES_PER_TEACHER, type RankOrderInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { RankOrderWriteDeps, StoredRankOrder } from '../types'
import { rankOrderLimitReached, unknownGroup } from './rankOrderErrors'
import { collectImageIds, syncRankOrderImages } from './rankOrderImages'

export type CreateRankOrderDeps = RankOrderWriteDeps & {
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreateRankOrderOptions = { isPublic?: boolean }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreateRankOrder(deps: CreateRankOrderDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function createOnce(
    teacherId: string,
    input: RankOrderInput,
    imageIds: string[],
    isPublic: boolean,
    codeLength: number,
  ): Promise<StoredRankOrder | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ rankOrder, images }) => {
        const created = await rankOrder.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic)
        if (created === null) throw new ShareTokenTaken()
        if (created === 'referenceMissing') throw new ReferenceMissing()
        await syncRankOrderImages(images, created.id, teacherId, imageIds)
        return created
      })
    } catch (error) {
      if (error instanceof ShareTokenTaken) return null
      if (error instanceof ReferenceMissing) return 'referenceMissing'
      throw error
    }
  }

  async function referenceMissingError(input: RankOrderInput): Promise<AppError> {
    if (!(await deps.rankOrder.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createRankOrder(
    teacherId: string,
    input: RankOrderInput,
    options: CreateRankOrderOptions = {},
  ): Promise<StoredRankOrder> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.rankOrder.groupExists(input.group))) throw unknownGroup()
    if ((await deps.rankOrder.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw rankOrderLimitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await createOnce(teacherId, input, imageIds, isPublic, codeLength)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
