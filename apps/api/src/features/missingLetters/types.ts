import type { MissingLettersInput } from '@nataskium/shared/schemas'

export type StoredMissingLetters = MissingLettersInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type MissingLettersImageLinks = {
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type MissingLettersImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export type MissingLettersRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredMissingLetters | null>
  create(
    teacherId: string,
    input: MissingLettersInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredMissingLetters | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: MissingLettersInput, expectedRevision?: Date): Promise<StoredMissingLetters | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredMissingLetters | null>
}

export type MissingLettersTransaction = <T>(
  work: (deps: { missingLetters: MissingLettersRepository; images: MissingLettersImageLinks }) => Promise<T>,
) => Promise<T>

export type MissingLettersWriteDeps = {
  missingLetters: MissingLettersRepository
  transaction: MissingLettersTransaction
  imageFiles: MissingLettersImageFiles | null
}
