import { ACTIVITY_STATS_BATCH_SIZE, activityKindSchema } from '@nataskium/shared/schemas'
import type { Prisma, PrismaClient } from '../../../generated/prisma/client'
import type { CompletionStatsRecord, OwnedActivityForStats, PublishedActivityStats, StatsRepository } from '../types'

async function lockStats(tx: Prisma.TransactionClient, quizId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`quiz-stats:${quizId}`}, 0))`
}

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

    async findPublishedStats(quizId, teacherId): Promise<PublishedActivityStats | null> {
      // Одно чтение: сводка и вопросы принадлежат одному снимку PostgreSQL.
      const [row] = await prisma.$queryRaw<PublishedActivityStats[]>`
        SELECT s.content_hash AS "contentHash", s.published_completions AS completions,
               s.published_percent_sum AS "percentSum",
               COALESCE((
                 SELECT jsonb_agg(jsonb_build_object(
                   'itemIndex', i.item_index, 'attempts', i.published_attempts, 'correct', i.published_correct
                 ) ORDER BY i.item_index)
                 FROM quiz_item_stats i
                 WHERE i.quiz_id = s.quiz_id AND i.published_attempts > 0
               ), '[]'::jsonb) AS items
        FROM quiz_stats s JOIN quizzes q ON q.id = s.quiz_id
        WHERE s.quiz_id = ${quizId}::uuid AND s.published_completions > 0
          AND q.teacher_id = ${teacherId}::uuid AND q.deleted_at IS NULL
      `
      return row ?? null
    },

    async recordCompletion(record: CompletionStatsRecord): Promise<void> {
      const indices = record.itemCorrect.map((_, index) => index)
      const corrects = record.itemCorrect.map((hit) => (hit ? 1 : 0))

      await prisma.$transaction(async (tx) => {
        // Сериализуем запись статистики по одному заданию: исключаем гонку между старой и новой версией вопросов
        await lockStats(tx, record.quizId)

        // Под блокировкой сверяем актуальное содержимое задания: запоздалый finish старой версии отбрасываем
        const [current] = await tx.$queryRaw<Array<{ type: string; questions: unknown }>>`
          SELECT type, questions FROM quizzes
          WHERE id = ${record.quizId}::uuid AND deleted_at IS NULL FOR SHARE
        `
        if (!current || !record.matchesCurrentContent(current.type, current.questions)) return

        // Если вопросы задания менялись — сбрасываем устаревшую статистику (каскад очистит quiz_item_stats)
        await tx.$executeRaw`
          DELETE FROM quiz_stats
          WHERE quiz_id = ${record.quizId}::uuid AND content_hash <> ${record.contentHash}
        `

        const [upserted] = await tx.$queryRaw<Array<{ epochCompletions: number }>>`
          INSERT INTO quiz_stats (quiz_id, content_hash, completions, percent_sum)
          VALUES (${record.quizId}::uuid, ${record.contentHash}, 1, ${record.percent}::bigint)
          ON CONFLICT (quiz_id) DO UPDATE SET
            completions = quiz_stats.completions + 1,
            percent_sum = quiz_stats.percent_sum + EXCLUDED.percent_sum
          WHERE quiz_stats.content_hash = EXCLUDED.content_hash
          RETURNING completions - baseline_completions AS "epochCompletions"
        `
        if (!upserted) return

        await tx.$executeRaw`
          INSERT INTO quiz_item_stats (quiz_id, item_index, attempts, correct)
          SELECT ${record.quizId}::uuid, idx, 1, cor
          FROM UNNEST(${indices}::smallint[], ${corrects}::int[]) AS t(idx, cor)
          ON CONFLICT (quiz_id, item_index) DO UPDATE SET
            attempts = quiz_item_stats.attempts + 1,
            correct = quiz_item_stats.correct + EXCLUDED.correct
        `

        if (upserted.epochCompletions % ACTIVITY_STATS_BATCH_SIZE !== 0) return

        // За пределами завершённой группы меняются только закрытые счётчики.
        await tx.$executeRaw`
          UPDATE quiz_stats SET published_completions = completions - baseline_completions,
                                published_percent_sum = percent_sum - baseline_percent_sum
          WHERE quiz_id = ${record.quizId}::uuid
        `
        await tx.$executeRaw`
          UPDATE quiz_item_stats SET published_attempts = attempts - baseline_attempts,
                                     published_correct = correct - baseline_correct
          WHERE quiz_id = ${record.quizId}::uuid
        `
      })
    },

    async deleteStats(quizId, teacherId): Promise<void> {
      await prisma.$transaction(async (tx) => {
        await lockStats(tx, quizId)
        await tx.quizStats.deleteMany({ where: { quizId, quiz: { teacherId } } })
      })
    },
  }
}
