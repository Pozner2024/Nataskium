import type { ShortAnswerInput } from '@nataskium/shared/schemas'

export type StoredShortAnswer = ShortAnswerInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type ShortAnswerImageLinks = {
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type ShortAnswerImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export type ShortAnswerRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredShortAnswer | null>
  create(
    teacherId: string,
    input: ShortAnswerInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredShortAnswer | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: ShortAnswerInput, expectedRevision?: Date): Promise<StoredShortAnswer | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredShortAnswer | null>
}

export type ShortAnswerTransaction = <T>(
  work: (deps: { shortAnswer: ShortAnswerRepository; images: ShortAnswerImageLinks }) => Promise<T>,
) => Promise<T>

export type ShortAnswerWriteDeps = {
  shortAnswer: ShortAnswerRepository
  transaction: ShortAnswerTransaction
  imageFiles: ShortAnswerImageFiles | null
}
