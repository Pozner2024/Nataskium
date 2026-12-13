import type { FolderSummary } from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import type { FolderRepository } from '../types'

const FOLDER_SELECT = {
  id: true,
  name: true,
  _count: {
    select: {
      quizzes: { where: { deletedAt: null } },
    },
  },
} satisfies Prisma.FolderSelect

type FolderRow = Prisma.FolderGetPayload<{ select: typeof FOLDER_SELECT }>

function toFolderSummary(row: FolderRow): FolderSummary {
  return {
    id: row.id,
    name: row.name,
    quizCount: row._count.quizzes,
  }
}

export function makeFolderRepository(prisma: Prisma.TransactionClient): FolderRepository {
  return {
    async listByTeacher(teacherId) {
      const rows = await prisma.folder.findMany({
        where: { teacherId },
        orderBy: { createdAt: 'asc' },
        select: FOLDER_SELECT,
      })
      return rows.map(toFolderSummary)
    },

    async countByTeacher(teacherId) {
      return prisma.folder.count({ where: { teacherId } })
    },

    async create(teacherId, name) {
      const row = await prisma.folder.create({
        data: { teacherId, name },
        select: FOLDER_SELECT,
      })
      return toFolderSummary(row)
    },

    async renameOwned(id, teacherId, name) {
      const { count } = await prisma.folder.updateMany({
        where: { id, teacherId },
        data: { name },
      })
      if (count !== 1) return null
      const row = await prisma.folder.findFirst({
        where: { id, teacherId },
        select: FOLDER_SELECT,
      })
      return row === null ? null : toFolderSummary(row)
    },

    async deleteOwned(id, teacherId) {
      const { count } = await prisma.folder.deleteMany({
        where: { id, teacherId },
      })
      return count === 1
    },
  }
}
