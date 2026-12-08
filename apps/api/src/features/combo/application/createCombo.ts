import { MAX_ACTIVITIES_PER_TEACHER, type ComboInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { randomShareToken } from '../../../shared/utils'
import type { ComboWriteDeps, StoredCombo } from '../types'
import { comboLimitReached, unknownGroup } from './comboErrors'
import { collectComboImageIds, syncComboImages } from './comboImages'

const CREATE_ATTEMPTS = 2

export type CreateComboDeps = ComboWriteDeps & {
  generateShareToken?: () => string
}

export type CreateComboOptions = { isPublic?: boolean }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreateCombo(deps: CreateComboDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken

  async function createOnce(
    teacherId: string,
    input: ComboInput,
    imageIds: string[],
    isPublic: boolean,
  ): Promise<StoredCombo | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ combo, images }) => {
        const created = await combo.create(teacherId, input, generateShareToken(), isPublic)
        if (created === null) throw new ShareTokenTaken()
        if (created === 'referenceMissing') throw new ReferenceMissing()
        await syncComboImages(images, created.id, teacherId, imageIds)
        return created
      })
    } catch (error) {
      if (error instanceof ShareTokenTaken) return null
      if (error instanceof ReferenceMissing) return 'referenceMissing'
      throw error
    }
  }

  async function referenceMissingError(input: ComboInput): Promise<AppError> {
    if (!(await deps.combo.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createCombo(
    teacherId: string,
    input: ComboInput,
    options: CreateComboOptions = {},
  ): Promise<StoredCombo> {
    const isPublic = options.isPublic ?? true
    const imageIds = collectComboImageIds(input, deps.imageFiles)
    if (!(await deps.combo.groupExists(input.group))) throw unknownGroup()
    if ((await deps.combo.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw comboLimitReached()
    for (let attempt = 1; attempt <= CREATE_ATTEMPTS; attempt++) {
      const created = await createOnce(teacherId, input, imageIds, isPublic)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token')
  }
}
