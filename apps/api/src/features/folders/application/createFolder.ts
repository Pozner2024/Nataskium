import { MAX_FOLDERS_PER_TEACHER, type FolderInput, type FolderSummary } from '@nataskium/shared/schemas'
import type { FolderRepository } from '../types'
import { folderLimitReached } from './folderErrors'

type Deps = {
  folders: Pick<FolderRepository, 'countByTeacher' | 'create'>
}

export function makeCreateFolder(deps: Deps) {
  return async function createFolder(teacherId: string, input: FolderInput): Promise<FolderSummary> {
    if ((await deps.folders.countByTeacher(teacherId)) >= MAX_FOLDERS_PER_TEACHER) {
      throw folderLimitReached()
    }
    return deps.folders.create(teacherId, input.name)
  }
}
