import { MAX_ACTIVITIES_PER_TEACHER, type PuzzleInput } from '@nataskium/shared/schemas'
import { type AppError, UnauthorizedError } from '../../../shared/errors'
import { JOIN_CODE_LENGTH_SCHEDULE, randomJoinCode, randomShareToken } from '../../../shared/utils'
import type { PuzzleWriteDeps, StoredPuzzle } from '../types'
import { imageStorageUnavailable, puzzleLimitReached, unknownGroup } from './puzzleErrors'
import { syncPuzzleImage } from './puzzleImages'

export type CreatePuzzleDeps = PuzzleWriteDeps & {
  generateShareToken?: () => string
  generateJoinCode?: (length: number) => string
}

export type CreatePuzzleOptions = { isPublic?: boolean }

class ShareTokenTaken extends Error {}
class ReferenceMissing extends Error {}

export function makeCreatePuzzle(deps: CreatePuzzleDeps) {
  const generateShareToken = deps.generateShareToken ?? randomShareToken
  const generateJoinCode = deps.generateJoinCode ?? randomJoinCode

  async function createOnce(
    teacherId: string,
    input: PuzzleInput,
    isPublic: boolean,
    codeLength: number,
  ): Promise<StoredPuzzle | null | 'referenceMissing'> {
    try {
      return await deps.transaction(async ({ puzzle, images }) => {
        const created = await puzzle.create(teacherId, input, generateShareToken(), generateJoinCode(codeLength), isPublic)
        if (created === null) throw new ShareTokenTaken()
        if (created === 'referenceMissing') throw new ReferenceMissing()
        await syncPuzzleImage(images, created.id, teacherId, input.content.imageId)
        return created
      })
    } catch (error) {
      if (error instanceof ShareTokenTaken) return null
      if (error instanceof ReferenceMissing) return 'referenceMissing'
      throw error
    }
  }

  async function referenceMissingError(input: PuzzleInput): Promise<AppError> {
    if (!(await deps.puzzle.groupExists(input.group))) return unknownGroup()
    return new UnauthorizedError()
  }

  return async function createPuzzle(
    teacherId: string,
    input: PuzzleInput,
    options: CreatePuzzleOptions = {},
  ): Promise<StoredPuzzle> {
    const isPublic = options.isPublic ?? !input.hiddenFromLibrary
    if (deps.imageFiles === null) throw imageStorageUnavailable()
    if (!(await deps.puzzle.groupExists(input.group))) throw unknownGroup()
    if ((await deps.puzzle.countByTeacher(teacherId)) >= MAX_ACTIVITIES_PER_TEACHER) throw puzzleLimitReached()
    for (const codeLength of JOIN_CODE_LENGTH_SCHEDULE) {
      const created = await createOnce(teacherId, input, isPublic, codeLength)
      if (created === 'referenceMissing') throw await referenceMissingError(input)
      if (created !== null) return created
    }
    throw new Error('Could not generate a unique share token or join code')
  }
}
