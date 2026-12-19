-- Расширяем список размеров. Все существующие пазлы остаются валидными.
BEGIN;

ALTER TABLE "quizzes"
  DROP CONSTRAINT "quizzes_puzzle_questions_check";
ALTER TABLE "quizzes"
  ADD CONSTRAINT "quizzes_puzzle_questions_check" CHECK (
    "type" <> 'puzzle' OR (
      jsonb_typeof("questions") = 'object'
      AND "questions" ?& ARRAY['imageId', 'size']
      AND "questions" - ARRAY['imageId', 'size'] = '{}'::jsonb
      AND jsonb_typeof("questions"->'imageId') = 'string'
      AND "questions"->>'imageId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND jsonb_typeof("questions"->'size') = 'number'
      AND "questions"->>'size' IN ('2', '3', '4', '5')
    )
  );

COMMIT;
