import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTIVITY_KINDS, INTRO_THEME_KEYS } from '@nataskium/shared/schemas'
import { describe, expect, it } from 'vitest'

const MIGRATIONS_DIR = fileURLToPath(new URL('../prisma/migrations', import.meta.url))

// Prisma не описывает CHECK в схеме: при пересоздании миграций они пропадут молча
const MANUAL_CHECKS = [
  ['teachers', 'teachers_email_lowercase_check', 'CHECK ("email" = lower("email"))'],
  ['teachers', 'teachers_login_method_check', 'CHECK ("password_hash" IS NOT NULL OR "google_id" IS NOT NULL)'],
  ['teachers', 'teachers_email_not_empty_check', `CHECK ("email" <> '')`],
  ['teachers', 'teachers_email_trimmed_check', String.raw`CHECK ("email" = btrim("email", E' \t\r\n'))`],
  ['teachers', 'teachers_password_hash_not_empty_check', `CHECK ("password_hash" <> '')`],
  ['teachers', 'teachers_google_id_not_empty_check', `CHECK ("google_id" <> '')`],
  ['teachers', 'teachers_display_name_length_check', 'CHECK (char_length("display_name") BETWEEN 1 AND 100)'],
  ['teachers', 'teachers_display_name_trimmed_check', String.raw`CHECK ("display_name" = btrim("display_name", E' \t\r\n'))`],
  ['teachers', 'teachers_password_hash_argon2id_check', `CHECK ("password_hash" LIKE '$argon2id$%')`],
  ['teachers', 'teachers_display_name_no_control_chars_check', String.raw`CHECK ("display_name" !~ '[\x01-\x1f\x7f-\x9f]')`],
  ['refresh_tokens', 'refresh_tokens_token_hash_format_check', `CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`],
  ['refresh_tokens', 'refresh_tokens_expires_after_created_check', 'CHECK ("expires_at" > "created_at")'],
  ['refresh_tokens', 'refresh_tokens_expires_within_family_check', 'CHECK ("expires_at" <= "family_expires_at")'],
  ['pending_registrations', 'pending_registrations_email_lowercase_check', 'CHECK ("email" = lower("email"))'],
  ['pending_registrations', 'pending_registrations_email_not_empty_check', `CHECK ("email" <> '')`],
  [
    'pending_registrations',
    'pending_registrations_email_trimmed_check',
    String.raw`CHECK ("email" = btrim("email", E' \t\r\n'))`,
  ],
  [
    'pending_registrations',
    'pending_registrations_password_hash_argon2id_check',
    `CHECK ("password_hash" LIKE '$argon2id$%')`,
  ],
  ['pending_registrations', 'pending_registrations_token_hash_format_check', `CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`],
  ['pending_registrations', 'pending_registrations_expires_after_created_check', 'CHECK ("expires_at" > "created_at")'],
  ['password_resets', 'password_resets_token_hash_format_check', `CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`],
  ['password_resets', 'password_resets_expires_after_created_check', 'CHECK ("expires_at" > "created_at")'],
  ['pending_google_links', 'pending_google_links_token_hash_format_check', `CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`],
  ['pending_google_links', 'pending_google_links_expires_after_created_check', 'CHECK ("expires_at" > "created_at")'],
  ['pending_google_links', 'pending_google_links_google_id_not_empty_check', `CHECK ("google_id" <> '')`],
  ['pending_google_links', 'pending_google_links_link_secret_hash_format_check', `CHECK ("link_secret_hash" ~ '^[0-9a-f]{64}$')`],
  ['pending_registrations', 'pending_registrations_display_name_length_check', 'CHECK (char_length("display_name") BETWEEN 1 AND 100)'],
  [
    'pending_registrations',
    'pending_registrations_display_name_trimmed_check',
    String.raw`CHECK ("display_name" = btrim("display_name", E' \t\r\n'))`,
  ],
  [
    'pending_registrations',
    'pending_registrations_display_name_no_control_chars_check',
    String.raw`CHECK ("display_name" !~ '[\x01-\x1f\x7f-\x9f]')`,
  ],
  ['pending_google_reauths', 'pending_google_reauths_state_hash_format_check', `CHECK ("state_hash" ~ '^[0-9a-f]{64}$')`],
  ['pending_google_reauths', 'pending_google_reauths_expires_after_created_check', 'CHECK ("expires_at" > "created_at")'],
  ['quizzes', 'quizzes_grading_scale_check', `CHECK ( "grading_scale" IN ('ten', 'five', 'letter', 'twelve', 'german', 'passfail', 'custom') )`],
  [
    'quizzes',
    'quizzes_custom_grading_scale_check',
    `CHECK ( ("grading_scale" = 'custom' AND "custom_grading_scale" IS NOT NULL AND jsonb_typeof("custom_grading_scale") = 'array' AND jsonb_array_length("custom_grading_scale") BETWEEN 2 AND 12) OR ("grading_scale" IS DISTINCT FROM 'custom' AND "custom_grading_scale" IS NULL) )`,
  ],
  ['quizzes', 'quizzes_title_not_empty_check', `CHECK ("title" <> '')`],
  ['quizzes', 'quizzes_share_token_not_empty_check', `CHECK ("share_token" <> '')`],
  ['quizzes', 'quizzes_join_code_check', `CHECK ("join_code" ~ '^[0-9]{4,8}$')`],
  ['quizzes', 'quizzes_timer_mode_check', `CHECK ("timer_mode" IN ('none', 'stopwatch', 'limit'))`],
  // IS NOT NULL в ветке limit обязателен: без него (limit, NULL) проходит CHECK
  [
    'quizzes',
    'quizzes_time_limit_check',
    `CHECK ( ("timer_mode" = 'limit' AND "time_limit_seconds" IS NOT NULL AND "time_limit_seconds" BETWEEN 60 AND 10800) OR ("timer_mode" <> 'limit' AND "time_limit_seconds" IS NULL) )`,
  ],
  ['quizzes', 'quizzes_intro_theme_check', `CHECK ("intro_theme" IN ('nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry', 'mechanics', 'nature-of-light', 'universe', 'matrix', 'cube', 'sands-of-time', 'crystallization', 'beyond-the-page', 'butterfly', 'sunny-desk', 'blossom', 'knowledge-engine', 'chalkboard'))`],
  ['quizzes', 'quizzes_type_check', `CHECK ("type" IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer', 'missingletters', 'puzzle', 'combo'))`],
  // CASE обязателен: в AND jsonb_array_length на не-массиве может вычислиться первым и бросить ошибку
  [
    'quizzes',
    'quizzes_matching_pairs_check',
    `CHECK ( "type" <> 'matching' OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 10 ELSE false END )`,
  ],
  [
    'quizzes',
    'quizzes_truefalse_items_check',
    `CHECK ( "type" <> 'truefalse' OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 30 ELSE false END )`,
  ],
  [
    'quizzes',
    'quizzes_fillblanks_questions_check',
    `CHECK ( "type" <> 'fillblanks' OR CASE WHEN jsonb_typeof("questions") = 'object' AND "questions" ?& ARRAY['segments', 'blanks'] AND ("questions" - 'segments' - 'blanks') = '{}'::jsonb AND jsonb_typeof("questions" -> 'segments') = 'array' AND jsonb_typeof("questions" -> 'blanks') = 'array' THEN jsonb_array_length("questions" -> 'blanks') BETWEEN 2 AND 20 AND jsonb_array_length("questions" -> 'segments') = jsonb_array_length("questions" -> 'blanks') + 1 AND NOT jsonb_path_exists("questions" -> 'segments', '$[*] ? (@.type() != "string")') AND NOT jsonb_path_exists("questions" -> 'blanks', '$[*] ? (@.type() != "string" || @ == "")') AND jsonb_path_exists("questions" -> 'segments', '$[*] ? (@ != "")') ELSE false END )`,
  ],
  [
    'quizzes',
    'quizzes_groupsort_questions_check',
    `CHECK ( "type" <> 'groupsort' OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 4 AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.name) || !exists(@.items) || @.name.type() != "string" || @.name == "" || @.items.type() != "array" || @.items.size() < 1 || @.items.size() > 15)') AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "name" && @.key != "items")') AND NOT jsonb_path_exists("questions", '$[*].items[*] ? (@.type() != "string" || @ == "")') AND jsonb_array_length(jsonb_path_query_array("questions", '$[*].items[*]')) BETWEEN 4 AND 30 ELSE false END )`,
  ],
  [
    'quizzes',
    'quizzes_anagram_questions_check',
    `CHECK ( "type" <> 'anagram' OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 20 AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.word) || !exists(@.hint) || @.word.type() != "string" || @.word == "" || @.hint.type() != "string")') AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "word" && @.key != "hint")') ELSE false END )`,
  ],
  [
    'quizzes',
    'quizzes_flippairs_questions_check',
    `CHECK ( "type" <> 'flippairs' OR CASE WHEN jsonb_typeof("questions") = 'array' THEN jsonb_array_length("questions") BETWEEN 2 AND 12 AND NOT jsonb_path_exists("questions", '$[*] ? (@.type() != "object" || !exists(@.text) || !exists(@.imageId) || @.text.type() != "string" || (@.imageId.type() != "string" && @.imageId.type() != "null") || (@.text == "" && @.imageId.type() == "null"))') AND NOT jsonb_path_exists("questions", '$[*].keyvalue() ? (@.key != "text" && @.key != "imageId")') ELSE false END )`,
  ],
  [
    'quizzes',
    'quizzes_puzzle_questions_check',
    `CHECK ( "type" <> 'puzzle' OR ( jsonb_typeof("questions") = 'object' AND "questions" ?& ARRAY['imageId', 'size'] AND "questions" - ARRAY['imageId', 'size'] = '{}'::jsonb AND jsonb_typeof("questions"->'imageId') = 'string' AND "questions"->>'imageId' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' AND jsonb_typeof("questions"->'size') = 'number' AND "questions"->>'size' IN ('2', '3', '4', '5') ) )`,
  ],
  [
    'quizzes',
    'quizzes_puzzle_no_grade_check',
    `CHECK ( "type" <> 'puzzle' OR ( "grading_scale" IS NULL AND "custom_grading_scale" IS NULL AND NOT "show_answers" ) )`,
  ],
  ['quizzes', 'quizzes_flippairs_no_grade_check', `CHECK ( "type" <> 'flippairs' OR ("grading_scale" IS NULL AND NOT "show_answers") )`],
  [
    'quizzes',
    'quizzes_crossword_questions_check',
    `CHECK ( "type" <> 'crossword' OR ( jsonb_typeof("questions") = 'object' AND jsonb_typeof("questions"->'words') = 'array' AND jsonb_array_length("questions"->'words') BETWEEN 3 AND 15 AND jsonb_typeof("questions"->'width') = 'number' AND jsonb_typeof("questions"->'height') = 'number' ) )`,
  ],
  [
    'quizzes',
    'quizzes_wordsearch_questions_check',
    `CHECK ( "type" <> 'wordsearch' OR ( jsonb_typeof("questions") = 'object' AND jsonb_typeof("questions"->'words') = 'array' AND jsonb_array_length("questions"->'words') BETWEEN 3 AND 12 AND jsonb_typeof("questions"->'grid') = 'array' AND jsonb_array_length("questions"->'grid') BETWEEN 6 AND 12 AND jsonb_typeof("questions"->'width') = 'number' AND jsonb_typeof("questions"->'height') = 'number' AND jsonb_typeof("questions"->'allowDiagonals') = 'boolean' ) )`,
  ],
  [
    'quizzes',
    'quizzes_rankorder_questions_check',
    `CHECK ( "type" <> 'rankorder' OR ( jsonb_typeof("questions") = 'object' AND jsonb_typeof("questions"->'items') = 'array' AND jsonb_array_length("questions"->'items') BETWEEN 3 AND 10 ) )`,
  ],
  [
    'quizzes',
    'quizzes_shortanswer_questions_check',
    `CHECK ( "type" <> 'shortanswer' OR ( jsonb_typeof("questions") = 'array' AND jsonb_array_length("questions") BETWEEN 1 AND 50 ) )`,
  ],
  [
    'quizzes',
    'quizzes_missingletters_questions_check',
    `CHECK ( "type" <> 'missingletters' OR ( jsonb_typeof("questions") = 'object' AND ("questions"->>'answerMode') IN ('keyboard', 'choices') AND ( ( ("questions"->>'format') = 'words' AND jsonb_typeof("questions"->'items') = 'array' AND jsonb_array_length("questions"->'items') BETWEEN 2 AND 20 ) OR ( ("questions"->>'format') = 'text' AND jsonb_typeof("questions"->'text') = 'string' AND char_length("questions"->>'text') BETWEEN 2 AND 2000 AND jsonb_typeof("questions"->'gaps') = 'array' AND jsonb_array_length("questions"->'gaps') BETWEEN 2 AND 20 ) ) ) )`,
  ],
  [
    'quizzes',
    'quizzes_combo_blocks_check',
    `CHECK ( "type" <> 'combo' OR ( jsonb_typeof("questions") = 'array' AND jsonb_array_length("questions") BETWEEN 2 AND 20 ) )`,
  ],
  ['library_groups', 'library_groups_slug_format_check', `CHECK ("slug" ~ '^[a-z][a-z0-9-]{1,39}$' AND "slug" <> 'quiz')`],
  [
    'library_groups',
    'library_groups_names_check',
    `CHECK ( jsonb_typeof("names") = 'object' AND "names" ?& ARRAY['ru', 'en', 'de', 'fr'] AND btrim("names" ->> 'ru') <> '' AND btrim("names" ->> 'en') <> '' AND btrim("names" ->> 'de') <> '' AND btrim("names" ->> 'fr') <> '' )`,
  ],
  ['quiz_stats', 'quiz_stats_content_hash_check', `CHECK (char_length("content_hash") = 64 AND "content_hash" ~ '^[0-9a-f]{64}$')`],
  ['quiz_stats', 'quiz_stats_completions_check', 'CHECK ("completions" >= 0)'],
  ['quiz_stats', 'quiz_stats_percent_sum_check', 'CHECK ("percent_sum" >= 0 AND "percent_sum" <= "completions"::bigint * 100)'],
  ['quiz_item_stats', 'quiz_item_stats_index_check', 'CHECK ("item_index" >= 0 AND "item_index" < 100)'],
  ['quiz_item_stats', 'quiz_item_stats_attempts_check', 'CHECK ("attempts" >= 0)'],
  ['quiz_item_stats', 'quiz_item_stats_correct_check', 'CHECK ("correct" >= 0 AND "correct" <= "attempts")'],
  ['ai_budgets', 'ai_budgets_used_check', `CHECK ("used" >= 0)`],
  ['folders', 'folders_name_check', `CHECK (char_length("name") BETWEEN 1 AND 60 AND "name" = btrim("name"))`],
  ['pending_registrations', 'pending_registrations_delivery_valid', `CHECK ( delivery_attempts >= 0 AND ((delivery_at IS NULL AND delivery_nonce IS NULL AND delivery_locale IS NULL) OR (delivery_at IS NOT NULL AND delivery_nonce IS NOT NULL AND delivery_locale IS NOT NULL)) )`],
  ['password_resets', 'password_resets_delivery_valid', `CHECK ( delivery_attempts >= 0 AND ((delivery_at IS NULL AND delivery_nonce IS NULL AND delivery_locale IS NULL) OR (delivery_at IS NOT NULL AND delivery_nonce IS NOT NULL AND delivery_locale IS NOT NULL)) )`],
  ['quiz_stats', 'quiz_stats_publication_check', `CHECK ( baseline_completions BETWEEN 0 AND completions AND baseline_percent_sum BETWEEN 0 AND LEAST(percent_sum, baseline_completions::bigint * 100) AND published_completions BETWEEN 0 AND completions - baseline_completions AND published_completions % 5 = 0 AND published_percent_sum BETWEEN 0 AND LEAST(percent_sum - baseline_percent_sum, published_completions::bigint * 100) )`],
  ['quiz_item_stats', 'quiz_item_stats_publication_check', `CHECK ( baseline_attempts BETWEEN 0 AND attempts AND baseline_correct BETWEEN 0 AND LEAST(correct, baseline_attempts) AND published_attempts BETWEEN 0 AND attempts - baseline_attempts AND published_correct BETWEEN 0 AND LEAST(correct - baseline_correct, published_attempts) )`],
]
// Без каскада удаление учителя оставило бы его сессии в базе (GDPR)
const PASSWORD_RESETS_CASCADE =
  'ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE'
// Одна ссылка сброса на учителя: replaceForTeacher — upsert по этому индексу
const PASSWORD_RESETS_UNIQUE_TEACHER = 'CREATE UNIQUE INDEX "password_resets_teacher_id_key" ON "password_resets"("teacher_id");'
const REFRESH_TOKENS_CASCADE =
  'ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE'

function readAllMigrations(): string {
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => readFileSync(join(MIGRATIONS_DIR, entry.name, 'migration.sql'), 'utf8'))
    .join('\n')
    // Закомментированный CHECK не применяется: комментарии убираются до сравнения
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
}

describe('миграции', () => {
  it.each(MANUAL_CHECKS)('%s: содержат ручной CHECK %s', (table, name, check) => {
    expect(readAllMigrations()).toContain(`ALTER TABLE "${table}" ADD CONSTRAINT "${name}" ${check};`)
  })

  it('имена ручных CHECK не повторяются', () => {
    const names = MANUAL_CHECKS.map(([, name]) => name)

    expect(new Set(names).size).toBe(names.length)
  })

  // Новый CHECK без строки в списке остался бы без защиты от пересоздания миграций
  it('все CHECK из миграций перечислены в списке', () => {
    // Set: последующие миграции могут пересоздать CHECK, тогда имя встретится несколько раз
    const inMigrations = [...new Set([...readAllMigrations().matchAll(/ADD CONSTRAINT "([^"]+)" CHECK/g)].map((match) => match[1]))]

    expect(inMigrations.sort()).toEqual(MANUAL_CHECKS.map(([, name]) => name).sort())
  })

  it('ссылка сброса — не больше одной на учителя: уникальный индекс по teacher_id', () => {
    expect(readAllMigrations()).toContain(PASSWORD_RESETS_UNIQUE_TEACHER)
  })

  it('неуникального индекса по teacher_id нет: его заменяет уникальный', () => {
    expect(readAllMigrations()).not.toContain('"password_resets_teacher_id_idx"')
  })

  it('незавершённая привязка Google — одна на учителя и удаляется вместе с ним', () => {
    expect(readAllMigrations()).toContain('CREATE UNIQUE INDEX "pending_google_links_teacher_id_key" ON "pending_google_links"("teacher_id");')
    expect(readAllMigrations()).toContain(
      'ALTER TABLE "pending_google_links" ADD CONSTRAINT "pending_google_links_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE',
    )
  })

  // Prisma не описывает в схеме частичные индексы, триггеры и данные: при пересоздании миграций они пропадут молча
  it.each([
    'INDEX "quizzes_deleted_at_idx"',
    'INDEX "quizzes_public_created_at_idx"',
    'INDEX "quizzes_public_group_created_at_idx"',
    'INDEX "quizzes_public_type_created_at_idx"',
    'CREATE TRIGGER queue_image_deletion AFTER DELETE ON quiz_images',
    'CREATE TRIGGER update_quiz_revision BEFORE UPDATE OF updated_at, questions, type ON quizzes',
    'INSERT INTO "library_groups"',
  ])('содержат добавленное вручную: %s', (sql) => {
    expect(readAllMigrations()).toContain(sql)
  })

  it('ссылки сброса пароля удаляются вместе с учителем', () => {
    expect(readAllMigrations()).toContain(PASSWORD_RESETS_CASCADE)
  })

  // Подтверждение удаления через Google: одна запись на учителя, хранится только HMAC состояния, удаляется с учителем
  it('подтверждение удаления через Google — одна запись на учителя, каскад и уникальный state_hash', () => {
    expect(readAllMigrations()).toContain('CREATE UNIQUE INDEX "pending_google_reauths_teacher_id_key" ON "pending_google_reauths"("teacher_id");')
    expect(readAllMigrations()).toContain('CREATE UNIQUE INDEX "pending_google_reauths_state_hash_key" ON "pending_google_reauths"("state_hash");')
    expect(readAllMigrations()).toContain(
      'ALTER TABLE "pending_google_reauths" ADD CONSTRAINT "pending_google_reauths_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE',
    )
  })

  // GDPR: строки картинок удаляются с учителем и с викториной; файлы попадают в очередь удаления через триггер
  it('картинки викторин: каскад от учителя и от викторины, индексы по FK', () => {
    const migrations = readAllMigrations()
    expect(migrations).toContain(
      'ALTER TABLE "quiz_images" ADD CONSTRAINT "quiz_images_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE',
    )
    expect(migrations).toContain(
      'ALTER TABLE "quiz_images" ADD CONSTRAINT "quiz_images_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE',
    )
    expect(migrations).toContain('CREATE INDEX "quiz_images_teacher_id_idx" ON "quiz_images"("teacher_id");')
    expect(migrations).toContain('CREATE INDEX "quiz_images_quiz_id_idx" ON "quiz_images"("quiz_id");')
    expect(migrations).toContain('CREATE INDEX "quiz_images_quiz_id_created_at_idx" ON "quiz_images"("quiz_id", "created_at");')
  })

  it('refresh-токены удаляются вместе с учителем', () => {
    expect(readAllMigrations()).toContain(REFRESH_TOKENS_CASCADE)
  })

  // Каждая новая тема пересоздаёт CHECK целиком: в базе действует последний, и он не должен потерять чужие темы
  it('последний quizzes_intro_theme_check в точности соответствует INTRO_THEME_KEYS', () => {
    const definitions = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name)
      .sort()
      .flatMap((name) => [
        ...readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8').matchAll(/ADD CONSTRAINT "quizzes_intro_theme_check"([^;]+);/g),
      ])
    const last = definitions.at(-1)?.[1] ?? ''
    const keys = [...last.matchAll(/'([^']+)'/g)].map(([, key]) => key)
    expect(keys.toSorted()).toEqual([...INTRO_THEME_KEYS].toSorted())
  })

  it('quizzes_type_check в точности соответствует ACTIVITY_KINDS (ADR-0017)', () => {
    const entry = MANUAL_CHECKS.find(([, name]) => name === 'quizzes_type_check')
    expect(entry).toBeDefined()
    const inCheck = [...(entry?.[2].matchAll(/'([^']+)'/g) ?? [])].map((match) => match[1])
    expect(inCheck).toEqual([...ACTIVITY_KINDS])
  })

  it('анонимная статистика удаляется каскадно вместе с заданием (ADR-0022)', () => {
    const migrations = readAllMigrations()
    expect(migrations).toContain(
      'ALTER TABLE "quiz_stats" ADD CONSTRAINT "quiz_stats_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE',
    )
    expect(migrations).toContain(
      'ALTER TABLE "quiz_item_stats" ADD CONSTRAINT "quiz_item_stats_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quiz_stats"("quiz_id") ON DELETE CASCADE',
    )
  })
})
