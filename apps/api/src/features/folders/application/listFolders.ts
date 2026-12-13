import type { FolderSummary } from '@nataskium/shared/schemas'
import type { FolderRepository } from '../types'

type Deps = {
  folders: Pick<FolderRepository, 'listByTeacher'>
}

export function makeListFolders(deps: Deps) {
  return async function listFolders(teacherId: string): Promise<FolderSummary[]> {
    return deps.folders.listByTeacher(teacherId)
  }
}
