import { activityKindSchema } from '@nataskium/shared/schemas'
import type { PrismaClient } from '../../../generated/prisma/client'
import type { CompletionStatsRecord, OwnedActivityForStats, StatsRepository, StoredActivityStats } from '../types'

export function makeStatsRepository(prisma: PrismaClient): StatsRepository {
  return {
    async findOwnedActivity(id, teacherId): Promise<OwnedActivityForStats | null> {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, deletedAt: null },
        select: { id: true, type: true, title: true, questions: true },
      })
      if (row === null) return null
      const parsedType = activityKindSchema.safeParse(row.type)
      if (!parsedType.success) return null
      return { id: row.id, type: parsedType.data, title: row.title, questions: row.questions }
    },

    async findStats(quizId): Promise<StoredActivityStats | null> {
      const row = await prisma.quizStats.findUnique({
        where: { quizId },
        select: {
          contentHash: true,
          completions: true,
          percentSum: true,
          items: {
            select: { itemIndex: true, attempts: true, correct: true },
            orderBy: { itemIndex: 'asc' },
          },
        },
      })
      if (row === null) return null
      return row
    },

    async recordCompletion(record: CompletionStatsRecord): Promise<void> {
      const indices = record.itemCorrect.map((_, index) => index)
      const corrects = record.itemCorrect.map((hit) => (hit ? 1 : 0))

      await prisma.$transaction(async (tx) => {
        // Сериализуем запись статистики по одному заданию: исключаем гонку между старой и новой версией вопросов
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`quiz-stats:${record.quizId}`}, 0))`

        // Под блокировкой сверяем актуальное содержимое задания: запоздалый finish старой версии отбрасываем
        const current = await tx.quiz.findFirst({
          where: { id: record.quizId, deletedAt: null },
          select: { type: true, questions: true },
        })
        if (current === null || !record.matchesCurrentContent(current.type, current.questions)) return

        // Если вопросы задания менялись — сбрасываем устаревшую статистику (каскад очистит quiz_item_stats)
        await tx.$executeRaw`
          DELETE FROM quiz_stats
          WHERE quiz_id = ${record.quizId}::uuid AND content_hash <> ${record.contentHash}
        `

        const upserted = await tx.$queryRaw<Array<{ quiz_id: string }>>`
          INSERT INTO quiz_stats (quiz_id, content_hash, completions, percent_sum)
          VALUES (${record.quizId}::uuid, ${record.contentHash}, 1, ${record.percent}::bigint)
          ON CONFLICT (quiz_id) DO UPDATE SET
            completions = quiz_stats.completions + 1,
            percent_sum = quiz_stats.percent_sum + EXCLUDED.percent_sum
          WHERE quiz_stats.content_hash = EXCLUDED.content_hash
          RETURNING quiz_id::text
        `
        if (upserted.length === 0) return

        await tx.$executeRaw`
          INSERT INTO quiz_item_stats (quiz_id, item_index, attempts, correct)
          SELECT ${record.quizId}::uuid, idx, 1, cor
          FROM UNNEST(${indices}::smallint[], ${corrects}::int[]) AS t(idx, cor)
          ON CONFLICT (quiz_id, item_index) DO UPDATE SET
            attempts = quiz_item_stats.attempts + 1,
            correct = quiz_item_stats.correct + EXCLUDED.correct
        `
      })
    },

    async deleteStats(quizId): Promise<void> {
      await prisma.quizStats.deleteMany({ where: { quizId } })
    },
  }
}
