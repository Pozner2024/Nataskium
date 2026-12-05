-- Тип задания «Расставь по порядку» (rankorder). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'rankorder' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'rankorder' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк rankorder нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_rankorder_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261205192700_add_rankorder_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder'));

-- Формат { "prompt": string, "startLabel": string, "endLabel": string, "items": [{ "text", "imageId" }] }; без оценки и без показа ответов
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_rankorder_questions_check" CHECK (
  "type" <> 'rankorder'
  OR (
    jsonb_typeof("questions") = 'object'
    AND jsonb_typeof("questions"->'items') = 'array'
    AND jsonb_array_length("questions"->'items') BETWEEN 3 AND 10
    AND "grading_scale" IS NULL
    AND "show_answers" = false
  )
);
