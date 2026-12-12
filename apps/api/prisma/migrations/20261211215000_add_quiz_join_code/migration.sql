-- Постоянный короткий цифровой код задания для входа учащихся (старт с 4 цифр, рост до 8).
ALTER TABLE "quizzes" ADD COLUMN "join_code" TEXT;

WITH numbered_quizzes AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS rn
  FROM "quizzes"
),
code_pool AS (
  SELECT code, ROW_NUMBER() OVER () AS rn
  FROM (
    SELECT gs::text AS code, 1 AS tier, random() AS rnd FROM generate_series(1000, 9999) AS gs
    UNION ALL
    SELECT gs::text AS code, 2 AS tier, random() AS rnd FROM generate_series(10000, 99999) AS gs
  ) AS candidates
  ORDER BY tier, rnd
)
UPDATE "quizzes" q
SET "join_code" = cp.code
FROM numbered_quizzes nq
JOIN code_pool cp ON cp.rn = nq.rn
WHERE q.id = nq.id;

ALTER TABLE "quizzes" ALTER COLUMN "join_code" SET NOT NULL;
CREATE UNIQUE INDEX "quizzes_join_code_key" ON "quizzes"("join_code");
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_join_code_check" CHECK ("join_code" ~ '^[0-9]{4,8}$');
