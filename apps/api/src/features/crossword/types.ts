import type { CrosswordInput } from '@nataskium/shared/schemas'

export type StoredCrossword = CrosswordInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type CrosswordRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredCrossword | null>
  create(
    teacherId: string,
    input: CrosswordInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
  ): Promise<StoredCrossword | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: CrosswordInput): Promise<boolean>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredCrossword | null>
}
