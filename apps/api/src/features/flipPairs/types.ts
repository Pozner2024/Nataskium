import type { FlipPairsInput } from '@nataskium/shared/schemas'

export type StoredFlipPairs = FlipPairsInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type FlipPairsImageLinks = {
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type FlipPairsImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export type FlipPairsRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredFlipPairs | null>
  create(
    teacherId: string,
    input: FlipPairsInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredFlipPairs | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: FlipPairsInput, expectedRevision?: Date): Promise<StoredFlipPairs | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredFlipPairs | null>
}

export type FlipPairsTransaction = <T>(
  work: (deps: { flipPairs: FlipPairsRepository; images: FlipPairsImageLinks }) => Promise<T>,
) => Promise<T>

export type FlipPairsWriteDeps = {
  flipPairs: FlipPairsRepository
  transaction: FlipPairsTransaction
  imageFiles: FlipPairsImageFiles | null
}
