-- Тип задания «Короткий ответ» (shortanswer). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'shortanswer' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'shortanswer' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк shortanswer нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_shortanswer_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261207115000_add_shortanswer_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer'));

-- Формат [{ "text": string, "imageId": string | null, "answers": string[] }] (1–50 вопросов)
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_shortanswer_questions_check" CHECK (
  "type" <> 'shortanswer'
  OR (
    jsonb_typeof("questions") = 'array'
    AND jsonb_array_length("questions") BETWEEN 1 AND 50
  )
);
