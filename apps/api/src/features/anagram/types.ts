import type { AnagramInput } from '@nataskium/shared/schemas'

export type StoredAnagram = AnagramInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type AnagramRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredAnagram | null>
  create(
    teacherId: string,
    input: AnagramInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredAnagram | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: AnagramInput, expectedRevision?: Date): Promise<StoredAnagram | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredAnagram | null>
}
