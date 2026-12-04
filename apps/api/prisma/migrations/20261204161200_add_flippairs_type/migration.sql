-- Тип задания «Открой пары» (flippairs, ADR-0021). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'flippairs' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'flippairs' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк flippairs нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_flippairs_no_grade_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_flippairs_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261204161200_add_flippairs_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs'));

-- Формат [{ "text": string, "imageId": string | null }]: 2..12 карточек, у каждой непустой text или imageId, без лишних ключей.
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_flippairs_questions_check" CHECK (
  "type" <> 'flippairs'
  OR CASE
    WHEN jsonb_typeof("questions") = 'array'
    THEN
      jsonb_array_length("questions") BETWEEN 2 AND 12
      AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.text) || !exists(@.imageId) || @.text.type() != "string" || (@.imageId.type() != "string" && @.imageId.type() != "null") || (@.text == "" && @.imageId.type() == "null"))')
      AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "text" && @.key != "imageId")')
    ELSE false
  END
);

-- «Открой пары» всегда без оценки и показа ответов (ADR-0021)
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_flippairs_no_grade_check" CHECK (
  "type" <> 'flippairs' OR ("grading_scale" IS NULL AND NOT "show_answers")
);
