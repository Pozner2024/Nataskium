import type { FolderSummary } from '@nataskium/shared/schemas'

export type FolderRepository = {
  listByTeacher(teacherId: string): Promise<FolderSummary[]>
  countByTeacher(teacherId: string): Promise<number>
  create(teacherId: string, name: string): Promise<FolderSummary>
  renameOwned(id: string, teacherId: string, name: string): Promise<FolderSummary | null>
  deleteOwned(id: string, teacherId: string): Promise<boolean>
}
