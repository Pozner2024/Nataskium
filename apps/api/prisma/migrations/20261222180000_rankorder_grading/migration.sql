-- «Расставь по порядку» получает шкалу и показ ответов (ADR-0025). Прежнее ограничение требовало grading_scale IS NULL
-- и show_answers = false, поэтому сохранение задания с настройками по умолчанию отвечало 500.
-- Порядок выката: миграция, затем API и web. Ограничение только ослабляется: существующие строки ему уже соответствуют.
--
-- Откат (вручную, только после отката кода и когда у строк rankorder нет шкалы и показа ответов): вернуть определение
-- из 20261205192700_add_rankorder_type
ALTER TABLE "quizzes"
  DROP CONSTRAINT "quizzes_rankorder_questions_check",
  ADD CONSTRAINT "quizzes_rankorder_questions_check"
  CHECK (
    "type" <> 'rankorder'
    OR (
      jsonb_typeof("questions") = 'object'
      AND jsonb_typeof("questions"->'items') = 'array'
      AND jsonb_array_length("questions"->'items') BETWEEN 3 AND 10
    )
  );
