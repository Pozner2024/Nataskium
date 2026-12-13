import type { FolderInput, FolderSummary } from '@nataskium/shared/schemas'
import type { FolderRepository } from '../types'
import { folderNotFound } from './folderErrors'

type Deps = {
  folders: Pick<FolderRepository, 'renameOwned'>
}

export function makeRenameFolder(deps: Deps) {
  return async function renameFolder(teacherId: string, id: string, input: FolderInput): Promise<FolderSummary> {
    const folder = await deps.folders.renameOwned(id, teacherId, input.name)
    if (folder === null) throw folderNotFound()
    return folder
  }
}
