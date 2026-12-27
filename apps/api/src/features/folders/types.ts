import type { FolderSummary } from '@nataskium/shared/schemas'

export type FolderRepository = {
  listByTeacher(teacherId: string): Promise<FolderSummary[]>
  create(teacherId: string, name: string, limit: number): Promise<FolderSummary | 'missingTeacher' | 'limitReached'>
  renameOwned(id: string, teacherId: string, name: string): Promise<FolderSummary | null>
  deleteOwned(id: string, teacherId: string): Promise<boolean>
}
