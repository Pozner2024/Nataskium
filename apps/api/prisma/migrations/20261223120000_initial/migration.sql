-- Начальная схема. До 2026-12-23 она собиралась из 44 миграций; объединены до появления рабочей БД.
-- Первая часть — вывод prisma migrate diff. Вторая добавлена вручную: Prisma не описывает в схеме CHECK, частичные
-- индексы, триггеры и данные. При пересоздании файла её легко потерять молча, см. apps/api/tests/migrations.test.ts

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "teachers" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "google_id" TEXT,
    "display_name" TEXT,
    "email_verified_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_budgets" (
    "key" TEXT NOT NULL,
    "teacher_id" UUID,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used" INTEGER NOT NULL,

    CONSTRAINT "ai_budgets_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "family_expires_at" TIMESTAMPTZ NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_registrations" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "display_name" TEXT,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivery_nonce" TEXT,
    "delivery_locale" TEXT,
    "delivery_at" TIMESTAMPTZ,
    "delivery_attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "pending_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivery_nonce" TEXT,
    "delivery_locale" TEXT,
    "delivery_at" TIMESTAMPTZ,
    "delivery_attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_google_links" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "google_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "link_secret_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_google_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_google_reauths" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "state_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_google_reauths_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quizzes" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "share_token" TEXT NOT NULL,
    "join_code" TEXT NOT NULL,
    "show_answers" BOOLEAN NOT NULL DEFAULT true,
    "shuffle_questions" BOOLEAN NOT NULL DEFAULT false,
    "grading_scale" TEXT,
    "custom_grading_scale" JSONB,
    "type" TEXT NOT NULL DEFAULT 'quiz',
    "questions" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    "group_slug" TEXT NOT NULL DEFAULT 'other',
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "public_number" SERIAL NOT NULL,
    "moderation_hidden_at" TIMESTAMPTZ,
    "timer_mode" TEXT NOT NULL DEFAULT 'none',
    "time_limit_seconds" INTEGER,
    "intro_theme" TEXT NOT NULL DEFAULT 'nataskium-night',
    "folder_id" UUID,

    CONSTRAINT "quizzes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "teacher_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_groups" (
    "slug" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "names" JSONB NOT NULL,

    CONSTRAINT "library_groups_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "quiz_images" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "quiz_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pending_image_deletions" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_image_deletions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_stats" (
    "quiz_id" UUID NOT NULL,
    "content_hash" TEXT NOT NULL,
    "completions" INTEGER NOT NULL DEFAULT 0,
    "percent_sum" BIGINT NOT NULL DEFAULT 0,
    "baseline_completions" INTEGER NOT NULL DEFAULT 0,
    "baseline_percent_sum" BIGINT NOT NULL DEFAULT 0,
    "published_completions" INTEGER NOT NULL DEFAULT 0,
    "published_percent_sum" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "quiz_stats_pkey" PRIMARY KEY ("quiz_id")
);

-- CreateTable
CREATE TABLE "quiz_item_stats" (
    "quiz_id" UUID NOT NULL,
    "item_index" SMALLINT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "baseline_attempts" INTEGER NOT NULL DEFAULT 0,
    "baseline_correct" INTEGER NOT NULL DEFAULT 0,
    "published_attempts" INTEGER NOT NULL DEFAULT 0,
    "published_correct" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "quiz_item_stats_pkey" PRIMARY KEY ("quiz_id","item_index")
);

-- CreateIndex
CREATE UNIQUE INDEX "teachers_email_key" ON "teachers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "teachers_google_id_key" ON "teachers"("google_id");

-- CreateIndex
CREATE INDEX "ai_budgets_teacher_id_idx" ON "ai_budgets"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_teacher_id_idx" ON "refresh_tokens"("teacher_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "pending_registrations_token_hash_key" ON "pending_registrations"("token_hash");

-- CreateIndex
CREATE INDEX "pending_registrations_delivery_at_idx" ON "pending_registrations"("delivery_at");

-- CreateIndex
CREATE INDEX "pending_registrations_email_idx" ON "pending_registrations"("email");

-- CreateIndex
CREATE INDEX "pending_registrations_expires_at_idx" ON "pending_registrations"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");

-- CreateIndex
CREATE INDEX "password_resets_delivery_at_idx" ON "password_resets"("delivery_at");

-- CreateIndex
CREATE INDEX "password_resets_expires_at_idx" ON "password_resets"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_teacher_id_key" ON "password_resets"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "pending_google_links_token_hash_key" ON "pending_google_links"("token_hash");

-- CreateIndex
CREATE INDEX "pending_google_links_expires_at_idx" ON "pending_google_links"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "pending_google_links_teacher_id_key" ON "pending_google_links"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "pending_google_reauths_state_hash_key" ON "pending_google_reauths"("state_hash");

-- CreateIndex
CREATE INDEX "pending_google_reauths_expires_at_idx" ON "pending_google_reauths"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "pending_google_reauths_teacher_id_key" ON "pending_google_reauths"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_share_token_key" ON "quizzes"("share_token");

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_join_code_key" ON "quizzes"("join_code");

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_public_number_key" ON "quizzes"("public_number");

-- CreateIndex
CREATE INDEX "quizzes_teacher_id_deleted_at_idx" ON "quizzes"("teacher_id", "deleted_at");

-- CreateIndex
CREATE INDEX "quizzes_teacher_id_folder_id_idx" ON "quizzes"("teacher_id", "folder_id");

-- CreateIndex
CREATE INDEX "folders_teacher_id_created_at_idx" ON "folders"("teacher_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "library_groups_sort_order_key" ON "library_groups"("sort_order");

-- CreateIndex
CREATE INDEX "quiz_images_teacher_id_idx" ON "quiz_images"("teacher_id");

-- CreateIndex
CREATE INDEX "quiz_images_quiz_id_idx" ON "quiz_images"("quiz_id");

-- CreateIndex
CREATE INDEX "quiz_images_quiz_id_created_at_idx" ON "quiz_images"("quiz_id", "created_at");

-- CreateIndex
CREATE INDEX "pending_image_deletions_created_at_id_idx" ON "pending_image_deletions"("created_at", "id");

-- AddForeignKey
ALTER TABLE "ai_budgets" ADD CONSTRAINT "ai_budgets_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_google_links" ADD CONSTRAINT "pending_google_links_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pending_google_reauths" ADD CONSTRAINT "pending_google_reauths_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_group_slug_fkey" FOREIGN KEY ("group_slug") REFERENCES "library_groups"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folders" ADD CONSTRAINT "folders_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_images" ADD CONSTRAINT "quiz_images_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_images" ADD CONSTRAINT "quiz_images_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quiz_stats"("quiz_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Добавлено вручную: частичные индексы библиотеки и корзины
CREATE INDEX "quizzes_deleted_at_idx" ON "quizzes" (deleted_at) WHERE (deleted_at IS NOT NULL);
CREATE INDEX "quizzes_public_created_at_idx" ON "quizzes" (created_at DESC, public_number DESC) WHERE (is_public AND (deleted_at IS NULL) AND (moderation_hidden_at IS NULL));
CREATE INDEX "quizzes_public_group_created_at_idx" ON "quizzes" (group_slug, created_at DESC, public_number DESC) WHERE (is_public AND (deleted_at IS NULL) AND (moderation_hidden_at IS NULL));
CREATE INDEX "quizzes_public_type_created_at_idx" ON "quizzes" (type, created_at DESC, public_number DESC) WHERE (is_public AND (deleted_at IS NULL) AND (moderation_hidden_at IS NULL));

-- Добавлено вручную: очередь удаления файлов картинок
CREATE FUNCTION queue_image_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO pending_image_deletions(id) VALUES (OLD.id) ON CONFLICT DO NOTHING;
    RETURN OLD;
END;
$$;

CREATE TRIGGER queue_image_deletion AFTER DELETE ON quiz_images
    FOR EACH ROW EXECUTE FUNCTION queue_image_deletion();

-- Добавлено вручную. Клиент хранит миллисекунды: разные сохранения не должны получить одинаковую версию.
-- При смене содержимого статистика задания обнуляется
CREATE FUNCTION update_quiz_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := GREATEST(date_trunc('milliseconds', NEW.updated_at),
                               date_trunc('milliseconds', OLD.updated_at) + interval '1 millisecond');
    IF OLD.type IS DISTINCT FROM NEW.type OR OLD.questions IS DISTINCT FROM NEW.questions THEN
        DELETE FROM quiz_stats WHERE quiz_id = OLD.id;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER update_quiz_revision BEFORE UPDATE OF updated_at, questions, type ON quizzes
    FOR EACH ROW EXECUTE FUNCTION update_quiz_revision();

-- Добавлено вручную: разделы библиотеки
INSERT INTO "library_groups" ("slug", "sort_order", "names") VALUES
  ('exact', 10, '{"de": "Mathematik und exakte Wissenschaften", "en": "Mathematics & Sciences", "fr": "Mathématiques et sciences exactes", "ru": "Точные науки"}'),
  ('creative', 20, '{"de": "Kreative und angewandte Fächer", "en": "Creative & Applied Sciences", "fr": "Sciences créatives et appliquées", "ru": "Творческие и прикладные науки"}'),
  ('it', 30, '{"de": "Informatik und Technologie", "en": "Computer Science & Technology", "fr": "Informatique et technologies", "ru": "Информатика и технологии"}'),
  ('natural', 40, '{"de": "Naturwissenschaften", "en": "Natural Sciences", "fr": "Sciences naturelles", "ru": "Естественные науки"}'),
  ('humanities', 50, '{"de": "Geisteswissenschaften", "en": "Humanities", "fr": "Sciences humaines", "ru": "Гуманитарные науки"}'),
  ('vocational', 60, '{"de": "Berufsbildung", "en": "Vocational Education", "fr": "Formation professionnelle", "ru": "Профессиональное обучение"}'),
  ('skills', 70, '{"de": "Kompetenzentwicklung", "en": "Skills Development", "fr": "Développement des compétences", "ru": "Развитие навыков"}'),
  ('other', 80, '{"de": "Sonstiges", "en": "Other", "fr": "Divers", "ru": "Разное"}');

-- Добавлено вручную: CHECK
ALTER TABLE "library_groups" ADD CONSTRAINT "library_groups_names_check"
    CHECK (
        jsonb_typeof("names") = 'object'
        AND "names" ?& ARRAY['ru', 'en', 'de', 'fr']
        AND btrim("names" ->> 'ru') <> ''
        AND btrim("names" ->> 'en') <> ''
        AND btrim("names" ->> 'de') <> ''
        AND btrim("names" ->> 'fr') <> ''
    );

ALTER TABLE "library_groups" ADD CONSTRAINT "library_groups_slug_format_check"
    CHECK ("slug" ~ '^[a-z][a-z0-9-]{1,39}$' AND "slug" <> 'quiz');

ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_delivery_valid"
    CHECK (
        delivery_attempts >= 0 AND
        ((delivery_at IS NULL AND delivery_nonce IS NULL AND delivery_locale IS NULL)
        OR (delivery_at IS NOT NULL AND delivery_nonce IS NOT NULL AND delivery_locale IS NOT NULL))
    );

ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_expires_after_created_check" CHECK ("expires_at" > "created_at");

ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_token_hash_format_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "pending_google_links" ADD CONSTRAINT "pending_google_links_expires_after_created_check" CHECK ("expires_at" > "created_at");

ALTER TABLE "pending_google_links" ADD CONSTRAINT "pending_google_links_google_id_not_empty_check" CHECK ("google_id" <> '');

ALTER TABLE "pending_google_links" ADD CONSTRAINT "pending_google_links_link_secret_hash_format_check" CHECK ("link_secret_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "pending_google_links" ADD CONSTRAINT "pending_google_links_token_hash_format_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "pending_google_reauths" ADD CONSTRAINT "pending_google_reauths_expires_after_created_check" CHECK ("expires_at" > "created_at");

ALTER TABLE "pending_google_reauths" ADD CONSTRAINT "pending_google_reauths_state_hash_format_check" CHECK ("state_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_delivery_valid"
    CHECK (
        delivery_attempts >= 0 AND
        ((delivery_at IS NULL AND delivery_nonce IS NULL AND delivery_locale IS NULL)
        OR (delivery_at IS NOT NULL AND delivery_nonce IS NOT NULL AND delivery_locale IS NOT NULL))
    );

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_display_name_length_check" CHECK (char_length("display_name") BETWEEN 1 AND 100);

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_display_name_no_control_chars_check" CHECK ("display_name" !~ '[\x01-\x1f\x7f-\x9f]');

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_display_name_trimmed_check" CHECK ("display_name" = btrim("display_name", E' \t\r\n'));

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_email_lowercase_check" CHECK ("email" = lower("email"));

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_email_not_empty_check" CHECK ("email" <> '');

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_email_trimmed_check" CHECK ("email" = btrim("email", E' \t\r\n'));

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_expires_after_created_check" CHECK ("expires_at" > "created_at");

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_password_hash_argon2id_check" CHECK ("password_hash" LIKE '$argon2id$%');

ALTER TABLE "pending_registrations" ADD CONSTRAINT "pending_registrations_token_hash_format_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_attempts_check" CHECK ("attempts" >= 0);

ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_correct_check" CHECK ("correct" >= 0 AND "correct" <= "attempts");

ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_index_check" CHECK ("item_index" >= 0 AND "item_index" < 100);

ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_publication_check"
    CHECK (
    baseline_attempts BETWEEN 0 AND attempts
    AND baseline_correct BETWEEN 0 AND LEAST(correct, baseline_attempts)
    AND published_attempts BETWEEN 0 AND attempts - baseline_attempts
    AND published_correct BETWEEN 0 AND LEAST(correct - baseline_correct, published_attempts)
);

ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_completions_check" CHECK ("completions" >= 0);

ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_content_hash_check" CHECK (char_length("content_hash") = 64 AND "content_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_percent_sum_check" CHECK ("percent_sum" >= 0 AND "percent_sum" <= "completions"::bigint * 100);

ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_publication_check"
    CHECK (
    baseline_completions BETWEEN 0 AND completions
    AND baseline_percent_sum BETWEEN 0 AND LEAST(percent_sum, baseline_completions::bigint * 100)
    AND published_completions BETWEEN 0 AND completions - baseline_completions
    AND published_completions % 5 = 0
    AND published_percent_sum BETWEEN 0 AND LEAST(percent_sum - baseline_percent_sum, published_completions::bigint * 100)
);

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

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_combo_blocks_check" CHECK (
  "type" <> 'combo'
  OR (
    jsonb_typeof("questions") = 'array'
    AND jsonb_array_length("questions") BETWEEN 2 AND 20
  )
);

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

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_custom_grading_scale_check" CHECK (
  ("grading_scale" = 'custom' AND "custom_grading_scale" IS NOT NULL AND jsonb_typeof("custom_grading_scale") = 'array' AND jsonb_array_length("custom_grading_scale") BETWEEN 2 AND 12)
  OR ("grading_scale" IS DISTINCT FROM 'custom' AND "custom_grading_scale" IS NULL)
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_fillblanks_questions_check" CHECK (
  "type" <> 'fillblanks'
  OR CASE
    WHEN jsonb_typeof("questions") = 'object'
      AND "questions" ?& ARRAY['segments', 'blanks']
      AND ("questions" - 'segments' - 'blanks') = '{}'::jsonb
      AND jsonb_typeof("questions" -> 'segments') = 'array'
      AND jsonb_typeof("questions" -> 'blanks') = 'array'
    THEN
      jsonb_array_length("questions" -> 'blanks') BETWEEN 2 AND 20
      AND jsonb_array_length("questions" -> 'segments') = jsonb_array_length("questions" -> 'blanks') + 1
      AND NOT jsonb_path_exists("questions" -> 'segments', '$[*] ? (@.type() != "string")')
      AND NOT jsonb_path_exists("questions" -> 'blanks', '$[*] ? (@.type() != "string" || @ == "")')
      AND jsonb_path_exists("questions" -> 'segments', '$[*] ? (@ != "")')
    ELSE false
  END
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_flippairs_no_grade_check" CHECK (
  "type" <> 'flippairs' OR ("grading_scale" IS NULL AND NOT "show_answers")
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_flippairs_questions_check" CHECK (
  "type" <> 'flippairs'
  OR CASE
    WHEN jsonb_typeof("questions") = 'array'
    THEN
      jsonb_array_length("questions") BETWEEN 2 AND 12
      AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.text) || !exists(@.imageId) || @.text.type() != "string" || (@.imageId.type() != "string" && @.imageId.type() != "null") || (@.text == "" && @.imageId.type() == "null"))')
      AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "text" && @.key != "imageId")')
    ELSE false
  END
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_grading_scale_check" CHECK (
  "grading_scale" IN ('ten', 'five', 'letter', 'twelve', 'german', 'passfail', 'custom')
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_groupsort_questions_check" CHECK (
  "type" <> 'groupsort'
  OR CASE
    WHEN jsonb_typeof("questions") = 'array'
    THEN
      jsonb_array_length("questions") BETWEEN 2 AND 4
      AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.name) || !exists(@.items) || @.name.type() != "string" || @.name == "" || @.items.type() != "array" || @.items.size() < 1 || @.items.size() > 15)')
      AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "name" && @.key != "items")')
      AND NOT jsonb_path_exists("questions", '$[*].items[*] ? (@.type() != "string" || @ == "")')
      AND jsonb_array_length(jsonb_path_query_array("questions", '$[*].items[*]')) BETWEEN 4 AND 30
    ELSE false
  END
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_intro_theme_check"
    CHECK ("intro_theme" IN ('nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry'));

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_join_code_check" CHECK ("join_code" ~ '^[0-9]{4,8}$');

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_matching_pairs_check" CHECK (
  "type" <> 'matching'
  OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 10 ELSE false END
);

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

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_puzzle_no_grade_check" CHECK (
    "type" <> 'puzzle' OR (
      "grading_scale" IS NULL AND "custom_grading_scale" IS NULL AND NOT "show_answers"
    )
  );

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_puzzle_questions_check" CHECK (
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

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_rankorder_questions_check"
  CHECK (
    "type" <> 'rankorder'
    OR (
      jsonb_typeof("questions") = 'object'
      AND jsonb_typeof("questions"->'items') = 'array'
      AND jsonb_array_length("questions"->'items') BETWEEN 3 AND 10
    )
  );

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_share_token_not_empty_check" CHECK ("share_token" <> '');

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_shortanswer_questions_check" CHECK (
  "type" <> 'shortanswer'
  OR (
    jsonb_typeof("questions") = 'array'
    AND jsonb_array_length("questions") BETWEEN 1 AND 50
  )
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_time_limit_check" CHECK (
  ("timer_mode" = 'limit' AND "time_limit_seconds" IS NOT NULL AND "time_limit_seconds" BETWEEN 60 AND 10800)
  OR ("timer_mode" <> 'limit' AND "time_limit_seconds" IS NULL)
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_timer_mode_check" CHECK ("timer_mode" IN ('none', 'stopwatch', 'limit'));

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_title_not_empty_check" CHECK ("title" <> '');

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_truefalse_items_check" CHECK (
  "type" <> 'truefalse'
  OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 30 ELSE false END
);

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_type_check" CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'missingletters', 'puzzle', 'combo'));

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

ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_expires_after_created_check" CHECK ("expires_at" > "created_at");

ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_expires_within_family_check" CHECK ("expires_at" <= "family_expires_at");

ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_token_hash_format_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_display_name_length_check" CHECK (char_length("display_name") BETWEEN 1 AND 100);

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_display_name_no_control_chars_check" CHECK ("display_name" !~ '[\x01-\x1f\x7f-\x9f]');

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_display_name_trimmed_check" CHECK ("display_name" = btrim("display_name", E' \t\r\n'));

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_email_lowercase_check" CHECK ("email" = lower("email"));

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_email_not_empty_check" CHECK ("email" <> '');

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_email_trimmed_check" CHECK ("email" = btrim("email", E' \t\r\n'));

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_google_id_not_empty_check" CHECK ("google_id" <> '');

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_login_method_check" CHECK ("password_hash" IS NOT NULL OR "google_id" IS NOT NULL);

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_password_hash_argon2id_check" CHECK ("password_hash" LIKE '$argon2id$%');

ALTER TABLE "teachers" ADD CONSTRAINT "teachers_password_hash_not_empty_check" CHECK ("password_hash" <> '');

ALTER TABLE "ai_budgets" ADD CONSTRAINT "ai_budgets_used_check"
    CHECK ("used" >= 0);

ALTER TABLE "folders" ADD CONSTRAINT "folders_name_check"
    CHECK (char_length("name") BETWEEN 1 AND 60 AND "name" = btrim("name"));
