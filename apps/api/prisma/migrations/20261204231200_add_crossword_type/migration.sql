-- Тип задания «Кроссворд» (crossword). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'crossword' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'crossword' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк crossword нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_crossword_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261204231200_add_crossword_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword'));

-- Формат { "width": number, "height": number, "words": [{ "word", "clue", "row", "col", "direction" }] }
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_crossword_questions_check" CHECK (
  "type" <> 'crossword'
  OR (
    jsonb_typeof("questions") = 'object'
    AND jsonb_typeof("questions"->'words') = 'array'
    AND jsonb_array_length("questions"->'words') BETWEEN 3 AND 15
    AND jsonb_typeof("questions"->'width') = 'number'
    AND jsonb_typeof("questions"->'height') = 'number'
  )
);
