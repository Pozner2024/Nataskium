-- Тип задания «Поиск слов» (wordsearch). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'wordsearch' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'wordsearch' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк wordsearch нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_wordsearch_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261205181200_add_wordsearch_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch'));

-- Формат { "width": number, "height": number, "allowDiagonals": boolean, "grid": string[][], "words": [{ "word", "row", "col", "direction" }] }
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_wordsearch_questions_check" CHECK (
  "type" <> 'wordsearch'
  OR (
    jsonb_typeof("questions") = 'object'
    AND jsonb_typeof("questions"->'words') = 'array'
    AND jsonb_array_length("questions"->'words') BETWEEN 3 AND 12
    AND jsonb_typeof("questions"->'grid') = 'array'
    AND jsonb_array_length("questions"->'grid') BETWEEN 6 AND 12
    AND jsonb_typeof("questions"->'width') = 'number'
    AND jsonb_typeof("questions"->'height') = 'number'
    AND jsonb_typeof("questions"->'allowDiagonals') = 'boolean'
  )
);
