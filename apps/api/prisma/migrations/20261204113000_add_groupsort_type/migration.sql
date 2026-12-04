-- Тип задания «Сортировка по группам» (groupsort). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'groupsort' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'groupsort' AND "deleted_at" IS NULL;
--   После повторного выката строки из списка можно вернуть ("deleted_at" = NULL) в пределах 30 дней, до purge.
--
-- Откат миграции (вручную, только после отката кода и когда строк groupsort нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_groupsort_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261204113000_add_groupsort_type';

-- Добавлено вручную: Prisma не описывает CHECK в схеме. Типы — ACTIVITY_KINDS из packages/shared
ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort'));

-- Формат [{ "name": string, "items": string[] }]: 2..4 группы, 1..15 карточек в группе, 4..30 карточек всего.
-- CASE обязателен: порядок вычисления AND/OR в PostgreSQL не гарантирован.
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_groupsort_questions_check" CHECK (
  "type" <> 'groupsort'
  OR CASE
    WHEN jsonb_typeof("questions") = 'array'
    THEN
      jsonb_array_length("questions") BETWEEN 2 AND 4
      AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.name) || !exists(@.items) || @.name.type() != "string" || @.name == "" || @.items.type() != "array" || @.items.size() < 1 || @.items.size() > 15)')
      AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "name" && @.key != "items")')
      AND NOT jsonb_path_exists("questions", '$[*].items[*] ? (@.type() != "string" || @ == "")')
      AND jsonb_array_length(jsonb_path_query_array("questions", '$[*].items[*]')) BETWEEN 4 AND 30
    ELSE false
  END
);
