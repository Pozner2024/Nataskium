-- Высокий риск. Перед применением на общей БД сделать резервную копию.
-- Порядок выката: миграция, затем API и web вместе. Старый код не читает тип puzzle.
-- Для отката сначала сохранить все строки puzzle с привязанными изображениями
-- и убедиться, что в quizzes нет строк puzzle, включая корзину.
-- Затем убрать обе проверки puzzle и восстановить quizzes_type_check из 20261213174000.

BEGIN;

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'missingletters', 'puzzle', 'combo'));
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_puzzle_questions_check" CHECK (
    "type" <> 'puzzle' OR (
      jsonb_typeof("questions") = 'object'
      AND "questions" ?& ARRAY['imageId', 'size']
      AND "questions" - ARRAY['imageId', 'size'] = '{}'::jsonb
      AND jsonb_typeof("questions"->'imageId') = 'string'
      AND "questions"->>'imageId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND jsonb_typeof("questions"->'size') = 'number'
      AND "questions"->>'size' IN ('2', '3', '4')
    )
  );
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_puzzle_no_grade_check" CHECK (
    "type" <> 'puzzle' OR (
      "grading_scale" IS NULL AND "custom_grading_scale" IS NULL AND NOT "show_answers"
    )
  );

COMMIT;
