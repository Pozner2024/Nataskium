import { MAX_ACTIVITIES_PER_TEACHER, type RankOrderInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { randomShareToken } from '../../../shared/utils'
import type { RankOrderWriteDeps, StoredRankOrder } from '../types'
import { rankOrderLimitReached, unknownGroup } from './rankOrderErrors'
import { collectImageIds, syncRankOrderImages } from './rankOrderImages'

const CREATE_ATTEMPTS = 2

export type CreateRankOrderDeps = RankOrderWriteDeps & {
  generateShareToken?: () => string
}

export type CreateRankOrderOptions = { isPublic?: boolean }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreateRankOrder(deps: CreateRankOrderDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken

  async function createOnce(
    teacherId: string,
    input: RankOrderInput,
    imageIds: string[],
    isPublic: boolean,
  ): Promise<StoredRankOrder | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ rankOrder, images }) => {
        const created = await rankOrder.create(teacherId, input, generateShareToken(), isPublic)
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
    const isPublic = options.isPublic ?? true
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.rankOrder.groupExists(input.group))) throw unknownGroup()
    if ((await deps.rankOrder.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw rankOrderLimitReached()
    for (let attempt = 1; attempt <= CREATE_ATTEMPTS; attempt++) {
      const created = await createOnce(teacherId, input, imageIds, isPublic)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token')
  }
}
