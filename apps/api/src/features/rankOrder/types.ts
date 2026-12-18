import type { RankOrderInput } from '@nataskium/shared/schemas'

export type StoredRankOrder = RankOrderInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

export type RankOrderImageLinks = {
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type RankOrderImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export type RankOrderRepository = {
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredRankOrder | null>
  create(
    teacherId: string,
    input: RankOrderInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
  ): Promise<StoredRankOrder | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: RankOrderInput, expectedRevision?: Date): Promise<StoredRankOrder | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  findByShareToken(token: string): Promise<StoredRankOrder | null>
}

export type RankOrderTransaction = <T>(
  work: (deps: { rankOrder: RankOrderRepository; images: RankOrderImageLinks }) => Promise<T>,
) => Promise<T>

export type RankOrderWriteDeps = {
  rankOrder: RankOrderRepository
  transaction: RankOrderTransaction
  imageFiles: RankOrderImageFiles | null
}
