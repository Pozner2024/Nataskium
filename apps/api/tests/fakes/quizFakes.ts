import { randomUUID } from 'node:crypto'
import { LIBRARY_THUMBNAIL_DEFINITIONS, TRASH_PAGE_SIZE } from '@nataskium/shared/schemas'
import type { QuizImageFiles, QuizImageLinks, QuizRepository, QuizTransaction, StoredQuiz } from '../../src/features/quizzes'

// Группы, которые «есть в БД» у фейка
const KNOWN_GROUPS = ['other', 'exact']

type FakeRecord = { teacherId: string; deletedAt: Date | null; folderId: string | null; quiz: StoredQuiz }

export function makeFakeQuizRepository(takenTokens: string[] = []) {
  const records: FakeRecord[] = []
  const usedTokens = new Set(takenTokens)
  const usedCodes = new Set<string>()
  const alive = (id: string, teacherId: string) =>
    records.find((r) => r.quiz.id === id && r.teacherId === teacherId && r.deletedAt === null)

  const repository: QuizRepository = {
    async listByTeacher(teacherId) {
      return records
        .filter((r) => r.teacherId === teacherId && r.deletedAt === null)
        .map(({ quiz, folderId }) => ({
          id: quiz.id,
          type: 'quiz' as const,
          title: quiz.title,
          questionCount: quiz.questions.length,
          gradingScale: quiz.gradingScale,
          shareToken: quiz.shareToken,
          joinCode: quiz.joinCode,
          introTheme: quiz.introTheme,
          folderId,
          head: quiz.questions.slice(0, LIBRARY_THUMBNAIL_DEFINITIONS),
        }))
    },
    async listTrashedByTeacher(teacherId, cursor) {
      return records
        .filter((r) => r.teacherId === teacherId && r.deletedAt !== null)
        .filter(({ quiz, deletedAt }) => !cursor || (deletedAt !== null && (
          deletedAt.toISOString() < cursor.deletedAt || (deletedAt.toISOString() === cursor.deletedAt && quiz.id < cursor.id)
        )))
        .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0) || b.quiz.id.localeCompare(a.quiz.id))
        .slice(0, TRASH_PAGE_SIZE + 1)
        .map(({ quiz, deletedAt, folderId }) => ({
          id: quiz.id,
          type: 'quiz' as const,
          title: quiz.title,
          questionCount: quiz.questions.length,
          gradingScale: quiz.gradingScale,
          shareToken: quiz.shareToken,
          joinCode: quiz.joinCode,
          introTheme: quiz.introTheme,
          folderId,
          deletedAt: (deletedAt ?? new Date()).toISOString(),
          head: quiz.questions.slice(0, LIBRARY_THUMBNAIL_DEFINITIONS),
        }))
    },
    async countByTeacher(teacherId) {
      return records.filter((r) => r.teacherId === teacherId && r.deletedAt === null).length
    },
    async findOwned(id, teacherId) {
      return alive(id, teacherId)?.quiz ?? null
    },
    async create(teacherId, input, shareToken, joinCode) {
      if (usedTokens.has(shareToken) || usedCodes.has(joinCode)) return null
      usedTokens.add(shareToken)
      usedCodes.add(joinCode)
      const quiz = { ...input, id: randomUUID(), shareToken, joinCode, updatedAt: new Date() }
      records.push({ teacherId, deletedAt: null, folderId: null, quiz })
      return quiz
    },
    async updateOwned(id, teacherId, input, expectedRevision) {
      const record = alive(id, teacherId)
      if (record === undefined) return null
      if (expectedRevision !== undefined && expectedRevision.getTime() !== record.quiz.updatedAt.getTime()) return null
      const updatedAt = new Date(Math.max(Date.now(), record.quiz.updatedAt.getTime() + 1))
      record.quiz = { ...record.quiz, ...input, updatedAt }
      return record.quiz
    },
    async groupExists(slug) {
      return KNOWN_GROUPS.includes(slug)
    },
    async softDeleteOwned(id, teacherId) {
      const record = alive(id, teacherId)
      if (record === undefined) return false
      record.deletedAt = new Date()
      return true
    },
    async restoreOwned(id, teacherId) {
      const record = records.find((r) => r.quiz.id === id && r.teacherId === teacherId && r.deletedAt !== null)
      if (record === undefined) return false
      record.deletedAt = null
      return true
    },
    async hardDeleteOwned(id, teacherId) {
      const index = records.findIndex((r) => r.quiz.id === id && r.teacherId === teacherId && r.deletedAt !== null)
      if (index === -1) return false
      records.splice(index, 1)
      return true
    },
    async folderOwnedByTeacher() {
      return true
    },
    async setFolderOwned(id, teacherId, folderId) {
      const record = alive(id, teacherId)
      if (record === undefined) return false
      record.folderId = folderId
      return true
    },
    async purgeDeletedBefore(olderThan) {
      const expired = records.filter((r) => r.deletedAt !== null && r.deletedAt < olderThan)
      for (const record of expired) records.splice(records.indexOf(record), 1)
      return expired.length
    },
    async findByShareToken(token) {
      return records.find((r) => r.quiz.shareToken === token && r.deletedAt === null)?.quiz ?? null
    },
    async findShareTokenByJoinCode(joinCode) {
      return records.find((r) => r.quiz.joinCode === joinCode && r.deletedAt === null)?.quiz.shareToken ?? null
    },
  }
  return repository
}

type FakeImageRow = { teacherId: string; quizId: string | null }

// Картинки в памяти: attach/detachMissing — с теми же условиями, что в репозитории quiz-images.
// Отката нет: состояние после ошибки внутри транзакции проверяют интеграционные тесты
export function makeFakeQuizImages() {
  const rows = new Map<string, FakeImageRow>()
  const removedFiles: string[] = []
  const failing = { removeFiles: false }

  const links: QuizImageLinks = {
    async attach(quizId, teacherId, ids) {
      const free = ids.filter((id) => {
        const row = rows.get(id)
        return row !== undefined && row.teacherId === teacherId && (row.quizId === null || row.quizId === quizId)
      })
      for (const id of free) rows.set(id, { teacherId, quizId })
      return free.length
    },
    async detachMissing(quizId, teacherId, keepIds) {
      const detached = [...rows].filter(([id, row]) => row.quizId === quizId && row.teacherId === teacherId && !keepIds.includes(id))
      for (const [id, row] of detached) rows.set(id, { ...row, quizId: null })
      return detached.map(([id]) => id)
    },
  }

  const files: QuizImageFiles = {
    publicUrl: (imageId) => `https://images.example.test/quiz-images/${imageId}.webp`,
    async removeFiles(imageIds) {
      if (failing.removeFiles) throw new Error('storage is down')
      removedFiles.push(...imageIds)
    },
    async deleteDetached(imageIds) {
      const detached = imageIds.filter((id) => rows.get(id)?.quizId === null)
      for (const id of detached) rows.delete(id)
      return detached
    },
  }

  return { links, files, rows, removedFiles, failing }
}

export function makeFakeQuizTransaction(quizzes: QuizRepository, images: QuizImageLinks): QuizTransaction {
  return (work) => work({ quizzes, images })
}
