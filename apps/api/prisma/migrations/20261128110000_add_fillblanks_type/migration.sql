-- Тип задания «Заполнение пропусков» (fillblanks). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип или падает на questions-объекте):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'fillblanks' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'fillblanks' AND "deleted_at" IS NULL;
--   После повторного выката строки из списка можно вернуть ("deleted_at" = NULL) в пределах 30 дней, до purge.
--
-- Откат миграции (вручную, только после отката кода и когда строк fillblanks нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_fillblanks_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261128110000_add_fillblanks_type';

-- Добавлено вручную: Prisma не описывает CHECK в схеме. Типы — ACTIVITY_KINDS из packages/shared
ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks'));

-- Формат { "segments": string[], "blanks": string[] }: 2..20 пропусков (MIN/MAX_FILL_BLANKS), сегментов ровно blanks + 1,
-- хотя бы один сегмент непустой, элементы строковые. CASE обязателен: порядок вычисления AND/OR в PostgreSQL не гарантирован.
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_fillblanks_questions_check" CHECK (
  "type" <> 'fillblanks'
  OR CASE
    WHEN jsonb_typeof("questions") = 'object'
      AND "questions" ?& ARRAY['segments', 'blanks']
      AND ("questions" - 'segments' - 'blanks') = '{}'::jsonb
      AND jsonb_typeof("questions" -> 'segments') = 'array'
      AND jsonb_typeof("questions" -> 'blanks') = 'array'
    THEN
      jsonb_array_length("questions" -> 'blanks') BETWEEN 2 AND 20
      AND jsonb_array_length("questions" -> 'segments') = jsonb_array_length("questions" -> 'blanks') + 1
      AND NOT jsonb_path_exists("questions" -> 'segments', '$[*] ? (@.type() != "string")')
      AND NOT jsonb_path_exists("questions" -> 'blanks', '$[*] ? (@.type() != "string" || @ == "")')
      AND jsonb_path_exists("questions" -> 'segments', '$[*] ? (@ != "")')
    ELSE false
  END
);
