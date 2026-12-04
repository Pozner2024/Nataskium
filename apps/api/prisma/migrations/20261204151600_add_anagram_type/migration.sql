-- Тип задания «Анаграмма» (anagram). Миграция ВЫСОКОГО РИСКА: down-миграций у Prisma нет; перед применением на общей БД — бэкап.
-- Порядок выката: сначала эта миграция, затем API и web вместе.
--
-- Откат кода (старый код парсит неизвестный тип):
--   1. Сохранить id затронутых строк: SELECT "id" FROM "quizzes" WHERE "type" = 'anagram' AND "deleted_at" IS NULL;
--   2. UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'anagram' AND "deleted_at" IS NULL;
--
-- Откат миграции (вручную, только после отката кода и когда строк anagram нет):
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_anagram_questions_check";
--   ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
--   ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort'));
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261204151600_add_anagram_type';

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_type_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram'));

-- Формат [{ "word": string, "hint": string }]: 2..20 слов, word не пустой, hint строковый, без лишних ключей.
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_anagram_questions_check" CHECK (
  "type" <> 'anagram'
  OR CASE
    WHEN jsonb_typeof("questions") = 'array'
    THEN
      jsonb_array_length("questions") BETWEEN 2 AND 20
      AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.word) || !exists(@.hint) || @.word.type() != "string" || @.word == "" || @.hint.type() != "string")')
      AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "word" && @.key != "hint")')
    ELSE false
  END
);
