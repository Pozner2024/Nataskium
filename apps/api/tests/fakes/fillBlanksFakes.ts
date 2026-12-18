import { randomUUID } from 'node:crypto'
import type { FillBlanksRepository, StoredFillBlanks } from '../../src/features/fillBlanks'

// Группы, которые «есть в БД» у фейка
const KNOWN_GROUPS = ['other', 'exact']

type FakeRecord = { teacherId: string; deletedAt: Date | null; isPublic: boolean; fillBlanks: StoredFillBlanks }

type FakeOptions = {
  takenTokens?: string[]
  // Неудалённые задания других типов у учителя: countByTeacher считает их вместе с fill-blanks
  otherActivities?: Record<string, number>
  // Учителя, удалённые при ещё действующем access-токене: create отвечает referenceMissing
  deletedTeachers?: string[]
}

export function makeFakeFillBlanksRepository(options: FakeOptions = {}) {
  const records: FakeRecord[] = []
  const usedTokens = new Set(options.takenTokens ?? [])
  const usedCodes = new Set<string>()
  const alive = (id: string, teacherId: string) =>
    records.find((r) => r.fillBlanks.id === id && r.teacherId === teacherId && r.deletedAt === null)

  const repository: FillBlanksRepository = {
    async countByTeacher(teacherId) {
      const own = records.filter((r) => r.teacherId === teacherId && r.deletedAt === null).length
      return own + (options.otherActivities?.[teacherId] ?? 0)
    },
    async groupExists(slug) {
      return KNOWN_GROUPS.includes(slug)
    },
    async findOwned(id, teacherId) {
      return alive(id, teacherId)?.fillBlanks ?? null
    },
    async create(teacherId, input, shareToken, joinCode, isPublic = true) {
      if (usedTokens.has(shareToken) || usedCodes.has(joinCode)) return null
      if (!KNOWN_GROUPS.includes(input.group) || options.deletedTeachers?.includes(teacherId)) return 'referenceMissing'
      usedTokens.add(shareToken)
      usedCodes.add(joinCode)
      const now = new Date()
      const fillBlanks: StoredFillBlanks = {
        ...input,
        id: randomUUID(),
        shareToken,
        joinCode,
        createdAt: now,
        updatedAt: now,
      }
      records.push({ teacherId, deletedAt: null, isPublic, fillBlanks })
      return fillBlanks
    },
    async updateOwned(id, teacherId, input, expectedRevision) {
      const record = alive(id, teacherId)
      if (record === undefined) return null
      if (expectedRevision !== undefined && expectedRevision.getTime() !== record.fillBlanks.updatedAt.getTime()) return null
      const updatedAt = new Date(Math.max(Date.now(), record.fillBlanks.updatedAt.getTime() + 1))
      record.fillBlanks = { ...record.fillBlanks, ...input, updatedAt }
      return record.fillBlanks
    },
    async findByShareToken(token) {
      return records.find((r) => r.fillBlanks.shareToken === token && r.deletedAt === null)?.fillBlanks ?? null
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
