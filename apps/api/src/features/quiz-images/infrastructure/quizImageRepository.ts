import type { Prisma, PrismaClient } from '../../../generated/prisma/client'
import { isForeignKeyViolation } from '../../../shared/infrastructure'
import type { QuizImageRepository } from '../types'

// Все картинки учителя, привязанные и нет: их файлы удаляются вместе с аккаунтом
export async function listTeacherImageIds(prisma: Prisma.TransactionClient, teacherId: string): Promise<string[]> {
  const rows = await prisma.quizImage.findMany({ where: { teacherId }, select: { id: true } })
  return rows.map((row) => row.id)
}

// Картинки одного задания учителя: читаются до окончательного удаления из корзины для немедленной очистки S3
export async function listQuizImageIds(
  prisma: Prisma.TransactionClient,
  quizId: string,
  teacherId: string,
): Promise<string[]> {
  const rows = await prisma.quizImage.findMany({ where: { quizId, teacherId }, select: { id: true } })
  return rows.map((row) => row.id)
}

// До завершения записи S3 ключ уже известен очистке, даже если API остановится.
// Отложенная запись живёт независимо от аккаунта и снимается атомарно с регистрацией файла.
export function makeImageWrites(prisma: PrismaClient) {
  return {
    async reserve(id: string) {
      await prisma.$executeRaw`
        INSERT INTO pending_image_deletions (id, created_at)
        VALUES (${id}::uuid, now() + interval '24 hours')
      `
    },
    async create(id: string, teacherId: string) {
      try {
        return await prisma.$transaction(async (tx) => {
          const claimed = await tx.$executeRaw`
            DELETE FROM pending_image_deletions WHERE id = ${id}::uuid AND created_at > clock_timestamp()
          `
          if (!claimed) throw new Error('Image write reservation expired')
          return tx.quizImage.create({ data: { id, teacherId }, select: { id: true } })
        })
      } catch (error) {
        if (isForeignKeyViolation(error)) return null
        throw error
      }
    },
  }
}

export function makeImageDeletionQueue(prisma: Prisma.TransactionClient) {
  return {
    async pending(limit: number, afterId?: string) {
      // Пропускаем резерв, который прямо сейчас снимается в транзакции создания картинки.
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM pending_image_deletions
        WHERE created_at <= now() AND (${afterId ?? null}::uuid IS NULL OR id > ${afterId ?? null}::uuid)
        ORDER BY id LIMIT ${limit} FOR UPDATE SKIP LOCKED
      `
      return rows.map(({ id }) => id)
    },
    async acknowledge(ids: string[]) {
      await prisma.pendingImageDeletion.deleteMany({ where: { id: { in: ids } } })
    },
  }
}

// Принимает и клиент транзакции: привязка картинок сохраняется вместе с викториной
export function makeQuizImageRepository(prisma: Prisma.TransactionClient): QuizImageRepository {
  return {
    // Внешний ключ у новой строки один — teacher_id: quiz_id при создании пуст
    async create(id, teacherId) {
      try {
        return await prisma.quizImage.create({ data: { id, teacherId }, select: { id: true } })
      } catch (error) {
        if (isForeignKeyViolation(error)) return null
        throw error
      }
    },

    async findOwned(ids, teacherId) {
      if (ids.length === 0) return []
      return prisma.quizImage.findMany({ where: { id: { in: [...ids] }, teacherId }, select: { id: true, quizId: true } })
    },

    async attach(quizId, teacherId, ids) {
      if (ids.length === 0) return 0
      const { count } = await prisma.quizImage.updateMany({
        where: { id: { in: [...ids] }, teacherId, OR: [{ quizId: null }, { quizId }] },
        data: { quizId },
      })
      return count
    },

    async detachMissing(quizId, teacherId, keepIds) {
      const rows = await prisma.quizImage.updateManyAndReturn({
        where: { quizId, teacherId, id: { notIn: [...keepIds] } },
        data: { quizId: null },
        select: { id: true },
      })
      return rows.map((row) => row.id)
    },

    async deleteRows(ids) {
      if (ids.length === 0) return
      await prisma.quizImage.deleteMany({ where: { id: { in: [...ids] } } })
    },

    // Одной командой: проверка quiz_id IS NULL и удаление атомарны относительно параллельной привязки.
    // В Prisma нет deleteManyAndReturn; запрос параметризован тегированным шаблоном
    async deleteDetached(ids) {
      if (ids.length === 0) return []
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        DELETE FROM quiz_images WHERE id = ANY(${[...ids]}::uuid[]) AND quiz_id IS NULL RETURNING id::text AS id
      `
      return rows.map((row) => row.id)
    },

    async listOrphans(olderThan, limit, afterId) {
      const rows = await prisma.quizImage.findMany({
        where: { quizId: null, createdAt: { lt: olderThan }, id: afterId ? { gt: afterId } : undefined },
        orderBy: { id: 'asc' },
        take: limit,
        select: { id: true },
      })
      return rows.map((row) => row.id)
    },

    async existingIds(ids) {
      if (ids.length === 0) return []
      const rows = await prisma.quizImage.findMany({ where: { id: { in: [...ids] } }, select: { id: true } })
      return rows.map((row) => row.id)
    },

    async countAll() {
      return prisma.quizImage.count()
    },
  }
}
