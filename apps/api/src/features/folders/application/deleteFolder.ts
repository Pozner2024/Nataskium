import type { FolderRepository } from '../types'
import { folderNotFound } from './folderErrors'

type Deps = {
  folders: Pick<FolderRepository, 'deleteOwned'>
}

export function makeDeleteFolder(deps: Deps) {
  return async function deleteFolder(teacherId: string, id: string): Promise<void> {
    if (!(await deps.folders.deleteOwned(id, teacherId))) {
      throw folderNotFound()
    }
  }
}
