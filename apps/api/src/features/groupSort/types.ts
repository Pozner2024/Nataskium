import type { GroupSortInput } from '@nataskium/shared/schemas'

export type StoredGroupSort = GroupSortInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

// Каждый метод с teacherId сам проверяет владельца, тип и deletedAt: чужое, удалённое и задание другого типа
// неотличимы от отсутствующего
export type GroupSortRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredGroupSort | null>
  create(
    teacherId: string,
    input: GroupSortInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredGroupSort | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: GroupSortInput, expectedRevision?: Date): Promise<StoredGroupSort | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredGroupSort | null>
}
