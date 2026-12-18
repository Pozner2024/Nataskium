import type { ComboInput } from '@nataskium/shared/schemas'

export type StoredCombo = ComboInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type ComboImageLinks = {
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type ComboImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export type ComboRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredCombo | null>
  create(
    teacherId: string,
    input: ComboInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
  ): Promise<StoredCombo | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: ComboInput, expectedRevision?: Date): Promise<StoredCombo | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredCombo | null>
}

export type ComboTransaction = <T>(
  work: (deps: { combo: ComboRepository; images: ComboImageLinks }) => Promise<T>,
) => Promise<T>

export type ComboWriteDeps = {
  combo: ComboRepository
  transaction: ComboTransaction
  imageFiles: ComboImageFiles | null
}
