-- Тип задания «Комбинированный тест» (combo) и собственная шкала оценок (custom_grading_scale).
-- Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.

ALTER TABLE "quizzes" ADD COLUMN "custom_grading_scale" JSONB;

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_grading_scale_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_grading_scale_check" CHECK ("grading_scale" IN ('ten', 'five', 'letter', 'custom'));

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_custom_grading_scale_check" CHECK (
  ("grading_scale" = 'custom' AND "custom_grading_scale" IS NOT NULL AND jsonb_typeof("custom_grading_scale") = 'array' AND jsonb_array_length("custom_grading_scale") BETWEEN 2 AND 12)
  OR ("grading_scale" IS DISTINCT FROM 'custom' AND "custom_grading_scale" IS NULL)
);

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'combo'));

-- Формат [{ "kind": "quiz" | "truefalse" | "shortanswer" | "anagram", ... }] (2–20 блоков)
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_combo_blocks_check" CHECK (
  "type" <> 'combo'
  OR (
    jsonb_typeof("questions") = 'array'
    AND jsonb_array_length("questions") BETWEEN 2 AND 20
  )
);
