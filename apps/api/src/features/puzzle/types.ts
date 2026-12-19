import type { PuzzleInput } from '@nataskium/shared/schemas'

export type StoredPuzzle = PuzzleInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type PuzzleImageLinks = {
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type PuzzleImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export type PuzzleRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredPuzzle | null>
  create(
    teacherId: string,
    input: PuzzleInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
  ): Promise<StoredPuzzle | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: PuzzleInput, expectedRevision?: Date): Promise<StoredPuzzle | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
}

export type PuzzleTransaction = <T>(
  work: (deps: { puzzle: PuzzleRepository; images: PuzzleImageLinks }) => Promise<T>,
) => Promise<T>

export type PuzzleWriteDeps = {
  puzzle: PuzzleRepository
  transaction: PuzzleTransaction
  imageFiles: PuzzleImageFiles | null
}
