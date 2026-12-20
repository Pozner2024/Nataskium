-- Частичные и сортировочные индексы для публичной библиотеки (ADR-0024) и фоновых очисток.
-- Старые полные индексы quizzes_group_slug_created_at_idx и quizzes_type_created_at_idx
-- заменяются частичными с public_number DESC для cursor-пагинации без скрытых и удалённых строк.
BEGIN;

DROP INDEX IF EXISTS "quizzes_group_slug_created_at_idx";
DROP INDEX IF EXISTS "quizzes_type_created_at_idx";

CREATE INDEX "quizzes_public_created_at_idx"
  ON "quizzes"("created_at" DESC, "public_number" DESC)
  WHERE "is_public" AND "deleted_at" IS NULL AND "moderation_hidden_at" IS NULL;

CREATE INDEX "quizzes_public_group_created_at_idx"
  ON "quizzes"("group_slug", "created_at" DESC, "public_number" DESC)
  WHERE "is_public" AND "deleted_at" IS NULL AND "moderation_hidden_at" IS NULL;

CREATE INDEX "quizzes_public_type_created_at_idx"
  ON "quizzes"("type", "created_at" DESC, "public_number" DESC)
  WHERE "is_public" AND "deleted_at" IS NULL AND "moderation_hidden_at" IS NULL;

CREATE INDEX "quizzes_deleted_at_idx"
  ON "quizzes"("deleted_at")
  WHERE "deleted_at" IS NOT NULL;

CREATE INDEX "pending_registrations_expires_at_idx"
  ON "pending_registrations"("expires_at");

COMMIT;
