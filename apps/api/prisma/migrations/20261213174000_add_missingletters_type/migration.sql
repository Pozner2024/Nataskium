-- Тип задания «Пропущенные буквы» (missingletters). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'missingletters' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'missingletters' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк missingletters нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_missingletters_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'combo'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261213174000_add_missingletters_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'missingletters', 'combo'));

-- Формат { "format": "words", "answerMode": "keyboard" | "choices", "items": [...] (2–20) }
-- или { "format": "text", "answerMode": "keyboard" | "choices", "text": string (2–2000), "gaps": [...] (2–20) }
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_missingletters_questions_check" CHECK (
  "type" <> 'missingletters'
  OR (
    jsonb_typeof("questions") = 'object'
    AND ("questions"->>'answerMode') IN ('keyboard', 'choices')
    AND (
      (
        ("questions"->>'format') = 'words'
        AND jsonb_typeof("questions"->'items') = 'array'
        AND jsonb_array_length("questions"->'items') BETWEEN 2 AND 20
      )
      OR (
        ("questions"->>'format') = 'text'
        AND jsonb_typeof("questions"->'text') = 'string'
        AND char_length("questions"->>'text') BETWEEN 2 AND 2000
        AND jsonb_typeof("questions"->'gaps') = 'array'
        AND jsonb_array_length("questions"->'gaps') BETWEEN 2 AND 20
      )
    )
  )
);
