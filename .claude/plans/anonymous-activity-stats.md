# План реализации: Анонимная статистика по вопросам (Отчёт для учителя)

## 1. Архитектурное решение (ADR)
- **Файл:** `docs/adr/0022-anonymous-activity-stats.md` (также обновить оглавление `docs/adr/README.md` и раздел «Результаты учеников» в `docs/architecture.md`).
- **Приватность (приоритет №1):** персональные данные и индивидуальные попытки учащихся не сохраняются — нет имён, аккаунтов, IP, cookie/fingerprint, строк попыток и временных меток `updated_at`/`last_played_at`.
- **Что хранится:** только обезличенные агрегаты на задание (`completions`, `percent_sum`) и по каждому вопросу/элементу (`item_index`, `attempts`, `correct`).
- **Изоляция библиотеки:** учитываются **только** прохождения по персональной ссылке/коду учителя (`/api/play/:shareToken/*`), **никогда** — прохождения из публичной библиотеки (`/api/library/play/:number/*`).
- **Смена содержимого:** счётчики привязаны к SHA-256 `content_hash` от `type` + `questions`. Правка вопросов сбрасывает устаревшую статистику, а перенос в папку, смена названия, темы, таймера или шкалы — **сохраняют** её.
- **Сброс вручную:** кнопка «Сбросить статистику» (удобно между разными классами).
- **Типы заданий:** все 11 проверяемых типов (`quiz`, `truefalse`, `matching`, `fillblanks`, `groupsort`, `anagram`, `crossword`, `wordsearch`, `shortanswer`, `missingletters`, `combo`). Игры без ошибок (`flippairs`, `rankorder`) не участвуют.

## 2. База данных и миграция (`apps/api/prisma`)
Аддитивная миграция с двумя новыми таблицами (существующие таблицы не меняются; в шапке `migration.sql` — инструкция ручного отката):
- `quiz_stats` (`quiz_id` PK + FK → `quizzes(id) ON DELETE CASCADE`, `content_hash`, `completions`, `percent_sum` BigInt; без `updated_at` ради приватности).
- `quiz_item_stats` (`quiz_id` FK → `quiz_stats(quiz_id) ON DELETE CASCADE`, `item_index` SmallInt, `attempts`, `correct`; PK `(quiz_id, item_index)`).
- Ручные `CHECK`-ограничения на формат `content_hash`, неотрицательность, `percent_sum <= completions * 100`, `0 <= item_index < 100`, `correct <= attempts` + регистрация в `apps/api/tests/migrations.test.ts`.
- Атомарная запись в `prisma.$transaction`: удаление при несовпадении `content_hash` → `INSERT ... ON CONFLICT DO UPDATE` в `quiz_stats` → batch-upsert через `UNNEST` в `quiz_item_stats` в отсортированном порядке индексов.

## 3. Shared-схемы (`packages/shared`)
- `packages/shared/schemas/stats.ts` + реэкспорт в `schemas/index.ts`:
  - `STATS_UNSUPPORTED_ACTIVITIES = ['flippairs', 'rankorder']`
  - `isStatsSupportedActivity(type)`
  - `activityStatItemSchema` (`index`, `label`, `sublabel`, `blockKind?`, `attempts`, `correct`, `wrong`, `errorRate`)
  - `activityStatsResponseSchema` (`activityId`, `type`, `title`, `supported`, `completions`, `averagePercent`, `items`)
- `packages/shared/routes/teacherPages.ts`: `activityStatsPath(id)` → `/teacher/activities/${id}/stats`.

## 4. Бэкенд (`apps/api`)
- Новая фича `apps/api/src/features/stats/`:
  - `application/activityStatsContent.ts` — канонический `contentHash` и извлечение `label`/`sublabel`/`blockKind` для всех 11 типов.
  - `application/recordCompletionStats.ts` — безопасная запись (`try/catch`, никогда не роняет ответ `finish` учащемуся, в логах ноль PII).
  - `application/getActivityStats.ts` — проверка владельца + `deletedAt IS NULL`, проверка `contentHash`.
  - `application/resetActivityStats.ts` — проверка владельца + `deletedAt IS NULL`, `DELETE FROM quiz_stats` (каскад на `quiz_item_stats`).
  - `infrastructure/statsRepository.ts`.
- В `apps/api/src/features/play/`:
  - `id: string` в 11 `Playable*` типах; опциональный `recordStats` во всех 11 `makeFinish*` (в `finishGroupSort` маппим перемешанные ответы в канонический плоский индекс `groups.flatMap(g => g.items)`).
  - В `app.ts` передаём `recordCompletionStats` **только** в `makePlayRouter` (`/api/play/*`), а `makeLibraryPlayRouter` оставляем без него.
- В `apps/api/src/features/quizzes/presentation/quizRoutes.ts`:
  - `GET /api/quizzes/:id/stats` (`requireAuth` + `readLimit`)
  - `DELETE /api/quizzes/:id/stats` (`requireAuth` + `writeLimit` → `204`)

## 5. Фронтенд (`apps/web`)
- API: `quizApi.getStats` / `quizApi.resetStats` в `src/entities/quiz/quizApi.ts`.
- Отдельная страница `/teacher/activities/[id]/stats.vue` → `TeacherActivityStatsPage.vue` → `widgets/activity-stats/ActivityStats.vue`:
  - шапка с «← Мои задания», названием, типом игры, кнопками «Обновить» и «Сбросить статистику» (`AppConfirmDialog`);
  - короткая заметка о приватности (имена и попытки учащихся не сохраняются; считаются только прохождения по ссылке/коду);
  - сводка KPI: прохождений, средний результат %, самый сложный вопрос (или «Ошибок нет!» при 0% ошибок);
  - переключатель сортировки: **«Сначала сложные»** (по умолчанию) / **«По порядку»**;
  - список вопросов с полосой доли ошибок и цифрами (`{errorRate}% ошибок`, `верно: {correct} из {attempts}`);
  - состояния: загрузка, пустое («Пока нет прохождений»), неподдерживаемый тип, ошибка, 404.
- Точка входа в «Моих заданиях»: пункт **«Отчёт»** в `ActivityMenu.vue` (для поддерживаемых типов) + кнопка **«Отчёт»** в режиме «Списком» (`MyActivities.vue` / `ManageActivities.vue`).
- Переводы в 4 локали (`ru`, `en`, `de`, `fr`) с термином «учащийся» + `docker restart nataskium-web-1`.

## 6. Порядок реализации
1. ADR `0022` + обновление `docs/adr/README.md` и `docs/architecture.md`.
2. `packages/shared` (`schemas/stats.ts`, `routes/teacherPages.ts`).
3. Prisma `schema.prisma` + миграция + `db:deploy` + обновление `migrations.test.ts`.
4. Бэкенд `features/stats` + `GET`/`DELETE /api/quizzes/:id/stats` + подключение `recordStats` в 11 `finish*` только для `/api/play`.
5. Фронтенд (`quizApi`, `widgets/activity-stats`, страница, `my-activities`, 4 локали) + визуальная проверка в браузере.
