-- Анонимная агрегированная статистика по вопросам для учителя (ADR-0022).
-- Аддитивная миграция: две новые таблицы (quiz_stats, quiz_item_stats), существующие таблицы не изменяются.
-- Перед применением на общей БД — бэкап.
--
-- Откат (вручную, после отката кода API):
--   DROP TABLE IF EXISTS "quiz_item_stats";
--   DROP TABLE IF EXISTS "quiz_stats";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261213222500_add_anonymous_activity_stats';

CREATE TABLE "quiz_stats" (
    "quiz_id" UUID NOT NULL,
    "content_hash" TEXT NOT NULL,
    "completions" INTEGER NOT NULL DEFAULT 0,
    "percent_sum" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "quiz_stats_pkey" PRIMARY KEY ("quiz_id")
);

CREATE TABLE "quiz_item_stats" (
    "quiz_id" UUID NOT NULL,
    "item_index" SMALLINT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "quiz_item_stats_pkey" PRIMARY KEY ("quiz_id","item_index")
);

ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quiz_stats"("quiz_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_content_hash_check" CHECK (char_length("content_hash") = 64 AND "content_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_completions_check" CHECK ("completions" >= 0);
ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_percent_sum_check" CHECK ("percent_sum" >= 0 AND "percent_sum" <= "completions"::bigint * 100);

ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_index_check" CHECK ("item_index" >= 0 AND "item_index" < 100);
ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_attempts_check" CHECK ("attempts" >= 0);
ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_correct_check" CHECK ("correct" >= 0 AND "correct" <= "attempts");
