import type { WordSearchInput } from '@nataskium/shared/schemas'

export type StoredWordSearch = WordSearchInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type WordSearchRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredWordSearch | null>
  create(
    teacherId: string,
    input: WordSearchInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredWordSearch | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: WordSearchInput, expectedRevision?: Date): Promise<StoredWordSearch | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredWordSearch | null>
}
