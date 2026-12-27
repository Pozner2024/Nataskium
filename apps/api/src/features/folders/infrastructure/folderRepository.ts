import type { FolderSummary } from '@nataskium/shared/schemas'
import type { Prisma, PrismaClient } from '../../../generated/prisma/client'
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

export function makeFolderRepository(prisma: PrismaClient): FolderRepository {
  return {
    async listByTeacher(teacherId) {
      const rows = await prisma.folder.findMany({
        where: { teacherId },
        orderBy: { createdAt: 'asc' },
        select: FOLDER_SELECT,
      })
      return rows.map(toFolderSummary)
    },

    async create(teacherId, name, limit) {
      return prisma.$transaction(async (tx) => {
        // Сериализуем проверку лимита и создание только для одного учителя.
        const teachers = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM teachers WHERE id = ${teacherId}::uuid FOR UPDATE
        `
        if (!teachers.length) return 'missingTeacher' as const
        const count = await tx.folder.count({ where: { teacherId } })
        if (count >= limit) return 'limitReached' as const

        const row = await tx.folder.create({ data: { teacherId, name }, select: FOLDER_SELECT })
        return toFolderSummary(row)
      })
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
