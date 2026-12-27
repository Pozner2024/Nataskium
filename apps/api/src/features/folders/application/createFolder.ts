import { MAX_FOLDERS_PER_TEACHER, type FolderInput, type FolderSummary } from '@nataskium/shared/schemas'
import { UnauthorizedError } from '../../../shared/errors'
import type { FolderRepository } from '../types'
import { folderLimitReached } from './folderErrors'

type Deps = {
  folders: Pick<FolderRepository, 'create'>
}

export function makeCreateFolder(deps: Deps) {
  return async function createFolder(teacherId: string, input: FolderInput): Promise<FolderSummary> {
    const result = await deps.folders.create(teacherId, input.name, MAX_FOLDERS_PER_TEACHER)
    if (result === 'missingTeacher') throw new UnauthorizedError()
    if (result === 'limitReached') throw folderLimitReached()
    return result
  }
}
