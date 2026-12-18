import { randomUUID } from 'node:crypto'
import type { TrueFalseRepository, StoredTrueFalse } from '../../src/features/trueFalse'

// Группы, которые «есть в БД» у фейка
const KNOWN_GROUPS = ['other', 'exact']

type FakeRecord = { teacherId: string; deletedAt: Date | null; isPublic: boolean; trueFalse: StoredTrueFalse }

type FakeOptions = {
  takenTokens?: string[]
  // Неудалённые задания других типов у учителя: countByTeacher считает их вместе с заданиями да/нет
  otherActivities?: Record<string, number>
  // Учителя, удалённые при ещё действующем access-токене: create отвечает referenceMissing
  deletedTeachers?: string[]
}

export function makeFakeTrueFalseRepository(options: FakeOptions = {}) {
  const records: FakeRecord[] = []
  const usedTokens = new Set(options.takenTokens ?? [])
  const usedCodes = new Set<string>()
  const alive = (id: string, teacherId: string) =>
    records.find((r) => r.trueFalse.id === id && r.teacherId === teacherId && r.deletedAt === null)

  const repository: TrueFalseRepository = {
    async countByTeacher(teacherId) {
      const own = records.filter((r) => r.teacherId === teacherId && r.deletedAt === null).length
      return own + (options.otherActivities?.[teacherId] ?? 0)
    },
    async groupExists(slug) {
      return KNOWN_GROUPS.includes(slug)
    },
    async findOwned(id, teacherId) {
      return alive(id, teacherId)?.trueFalse ?? null
    },
    async create(teacherId, input, shareToken, joinCode, isPublic = true) {
      if (usedTokens.has(shareToken) || usedCodes.has(joinCode)) return null
      if (!KNOWN_GROUPS.includes(input.group) || options.deletedTeachers?.includes(teacherId)) return 'referenceMissing'
      usedTokens.add(shareToken)
      usedCodes.add(joinCode)
      const trueFalse = { ...input, id: randomUUID(), shareToken, joinCode, updatedAt: new Date() }
      records.push({ teacherId, deletedAt: null, isPublic, trueFalse })
      return trueFalse
    },
    async updateOwned(id, teacherId, input, expectedRevision) {
      const record = alive(id, teacherId)
      if (record === undefined) return null
      if (expectedRevision !== undefined && expectedRevision.getTime() !== record.trueFalse.updatedAt.getTime()) return null
      const updatedAt = new Date(Math.max(Date.now(), record.trueFalse.updatedAt.getTime() + 1))
      record.trueFalse = { ...record.trueFalse, ...input, updatedAt }
      return record.trueFalse
    },
    async findByShareToken(token) {
      return records.find((r) => r.trueFalse.shareToken === token && r.deletedAt === null)?.trueFalse ?? null
    },
    async softDeleteOwned(id, teacherId) {
      const record = alive(id, teacherId)
      if (record === undefined) return false
      record.deletedAt = new Date()
      return true
    },
  }

  return { repository, records }
}
