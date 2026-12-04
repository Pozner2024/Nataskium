# План реализации типа задания «Сортировка по группам» (`groupsort`)

## Цель
Добавить новый тип обучающего задания «Сортировка по группам» (`groupsort`) через все слои Nataskium: `@nataskium/shared`, PostgreSQL/Prisma, Hono API (CRUD, `/api/play`, `/api/library`, `/api/ai`), Nuxt/FSD фронтенд (редактор учителя, страница задания, кабинет, библиотека, AI-генерация) и 4 локали (`ru`, `en`, `de`, `fr`).

---

## 1. Конвенция именования

| Слой / место | Существующий паттерн | Новый тип |
| --- | --- | --- |
| `ACTIVITY_KINDS` и колонка `quizzes.type` | `'quiz'`, `'matching'`, `'truefalse'`, `'fillblanks'` | `'groupsort'` (`GROUP_SORT_ACTIVITY`) |
| URL-slug (`GAME_TYPE_SLUGS`, страницы) | `true-false`, `fill-blanks` | `group-sort` (`/games/group-sort`, `/teacher/group-sort/new`, `/teacher/group-sort/[id]`) |
| API-маршруты кабинета | `/api/matchings`, `/api/true-false`, `/api/fill-blanks` | `/api/group-sort` (`GROUP_SORT_ROUTES_BASE_PATH`) |
| API-маршруты игры | `/api/play/:shareToken/fill-blanks/finish` | `/api/play/:shareToken/group-sort/finish` (+ опционально `/check`) и зеркало в `/api/library/play/:number/group-sort/...` |
| Фича бэкенда (`apps/api/src/features/`) | `matchings/`, `trueFalse/`, `fillBlanks/` | `groupSort/` |
| Слайсы фронтенда (`apps/web/src/`) | `entities/fill-blanks`, `widgets/fill-blanks-editor`, `widgets/fill-blanks-play` | `entities/group-sort`, `widgets/group-sort-editor`, `widgets/group-sort-play` |
| Страница редактора ФСД | `src/pages/FillBlanksEditorPage.vue` | `src/pages/GroupSortEditorPage.vue` |

---

## 2. Структура данных и безопасность ответов

- Хранение в `quizzes.questions` (JSON): массив групп `Array<{ name: string; items: string[] }>`.
- Миграция БД: обновить `quizzes_type_check` (добавить `'groupsort'`) и добавить `quizzes_groupsort_questions_check`.
- Изображения: v1 — только текст (как в `matching`, `truefalse`, `fillblanks`).
- Нормализация `groupSortKey(text)` (`NFC + trim + collapse whitespace + toLowerCase`): названия групп уникальны, тексты карточек уникальны по всему заданию.
- `GET /api/play/:shareToken` (`.strict()`) отдаёт `groups: string[]` и `items: string[]` (перемешанные сервером через `secureShuffle`), без связей `item → group`.
- `toActivityThumbnail` возвращает только названия групп и `itemCount`, без `items`.
- `POST /api/play/:shareToken/group-sort/finish` проверяет ответы на сервере и считает оценку через `summarizeQuiz` строго по проценту правильных карточек.

---

## 3. Этапы реализации

1. **Shared-контракты и роуты** — `packages/shared/schemas/groupSort.ts`, обновление `activity.ts`, `playActivity.ts`, `library.ts`, `ai.ts`, `index.ts`, `routes/gamePages.ts`, `routes/teacherPages.ts` + unit-тесты.
2. **Миграция БД** — `apps/api/prisma/migrations/<timestamp>_add_groupsort_type/migration.sql` + комментарий в `schema.prisma`.
3. **Бэкенд: CRUD, Play, Library, Thumbnails** — `features/groupSort/`, `finishGroupSort.ts`, `getPlayActivity.ts`, `playRoutes.ts`, `libraryPlayRoutes.ts`, `takeLibraryQuiz.ts`, `quizRepository.ts`, `libraryRepository.ts`, `activityThumbnail.ts`, `app.ts`.
4. **Бэкенд: AI-генерация** — `buildActivityPrompt.ts`, `parseActivityOutput.ts` + unit-тесты.
5. **Фронтенд: общие точки интеграции и локали** — `entities/group-sort`, `entities/activity` (`activityTypes`, `GameTypePreview`, `ActivityThumbnail`), `ActivitySettings`, `useMyActivities`, `TeacherAiPage`, 4 локали (`ru`, `en`, `de`, `fr`) + `docker restart nataskium-web-1`.
6. **Фронтенд: редактор учителя** — `widgets/group-sort-editor` (`GroupSortEditor.vue`, `store.ts`, валидация, inline `ActivitySettings` + `AiInlineGenerator`), `GroupSortEditorPage.vue`, тонкие роуты `app/pages/teacher/group-sort/{new,[id]}.vue`.
7. **Фронтенд: страница задания (`/play/:token`)** — `widgets/group-sort-play` (`GroupSortPlay.vue`, `store.ts`, `GroupSortBoard.vue`, `GroupSortResult.vue`, таймер) + подключение в `PlayPage.vue`.

---

## 4. Открытые вопросы для согласования
1. Режим проверки на странице задания: пакетный (в конце по кнопке «Проверить») или пошаговый (мгновенный фидбек на каждую карточку).
2. Лимит групп: 2–6 или 2–4 (для компактной сетки 2×2 на 375px).
3. UX игры на мобильном (375px): колода «одна карточка сверху + кнопки-группы снизу» (touch-first).
4. AI-генерация: одно поле `count` (количество карточек, группы AI выбирает сам) или отдельное поле для числа групп.
5. Нужен ли новый ADR (`docs/adr/0021-group-sort.md`).
