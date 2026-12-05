# Plan: Word Search («Поиск слов»)

## Goal
Реализовать новый тип интерактивного задания **«Поиск слов»** (`wordsearch` / `word-search`) через все слои Nataskium: миграция Prisma, генератор и валидатор сетки в `packages/shared`, CRUD/Play/Library/AI API в `apps/api`, редактор учителя, игровой виджет (mobile-first 375px), витрина типов, миниатюры и переводы `ru/en/de/fr` в `apps/web`.

## Naming Conventions
По образцу `truefalse`/`true-false`, `fillblanks`/`fill-blanks`, `groupsort`/`group-sort`, `flippairs`/`flip-pairs`:
- `ACTIVITY_KINDS` и колонка `quizzes.type`: `'wordsearch'` (`WORD_SEARCH_ACTIVITY`)
- URL slug (`GAME_TYPE_SLUGS`, маршруты `/games/word-search`, `/teacher/word-search/*`, `/api/word-search`, `/api/play/:token/word-search/*`): `'word-search'`
- Shared-субпакет: `@nataskium/shared/word-search` (`packages/shared/word-search/`)
- Backend feature: `apps/api/src/features/wordSearch/`
- Frontend slices: `entities/word-search`, `widgets/word-search-editor`, `widgets/word-search-play`

---

## Files to Create

### Shared (`packages/shared`)
- `packages/shared/word-search/normalize.ts` — нормализация букв и слов (`splitWordSearchCells`, `wordSearchCellKey`, `wordSearchKey`: NFC, `toUpperCase().toLowerCase()`, `ё → е`, разворачивание `ß → ss`).
- `packages/shared/word-search/alphabet.ts` — определение алфавита для шумовых букв по набору введённых слов (кириллица, латиница + встреченные диакритики `ÄÖÜÉÈÊÀÂÇ...`, fallback на пул букв из слов).
- `packages/shared/word-search/layout.ts` — детерминированный генератор сетки (`generateWordSearchLayout(words, options, seed)`), проверка направлений, заполнение шумом с защитой от случайных дублей загаданных слов, и валидатор (`validateWordSearchContent`).
- `packages/shared/word-search/index.ts` — публичный API субпакета.
- `packages/shared/word-search/layout.test.ts` — unit-тесты генератора, алфавита, защиты от дублей и валидатора.
- `packages/shared/schemas/wordSearch.ts` — Zod-схемы (`wordSearchInputSchema`, `wordSearchResponseSchema`, `wordSearchContentSchema`, `wordSearchDraftWordsSchema`, `playWordSearchResponseSchema`, `playWordSearchCheckInputSchema`, `playWordSearchCheckResponseSchema`, `playWordSearchFinishInputSchema`, `playWordSearchFinishResponseSchema`) и константы границ.

### Backend (`apps/api`)
- `apps/api/prisma/migrations/<timestamp>_add_word_search/migration.sql` — расширение CHECK `quizzes_type_check` + добавление CHECK `quizzes_wordsearch_questions_check`. **[HIGH RISK]**
- `apps/api/src/features/wordSearch/types.ts` — типы `StoredWordSearch`, `WordSearchRepository`.
- `apps/api/src/features/wordSearch/application/wordSearchErrors.ts` — `wordSearchNotFound`, `wordSearchLimitReached`, `wordSearchGroupNotFound`.
- `apps/api/src/features/wordSearch/application/getWordSearch.ts` — `makeGetWordSearch`.
- `apps/api/src/features/wordSearch/application/createWordSearch.ts` — `makeCreateWordSearch`.
- `apps/api/src/features/wordSearch/application/updateWordSearch.ts` — `makeUpdateWordSearch`.
- `apps/api/src/features/wordSearch/application/deleteWordSearch.ts` — `makeDeleteWordSearch`.
- `apps/api/src/features/wordSearch/infrastructure/wordSearchRepository.ts` — `makeWordSearchRepository(prisma)`.
- `apps/api/src/features/wordSearch/presentation/wordSearchRoutes.ts` — `WORD_SEARCH_ROUTES_BASE_PATH = '/api/word-search'`, `makeWordSearchRouter`.
- `apps/api/src/features/wordSearch/index.ts` — публичный API фичи.
- `apps/api/src/features/play/application/checkWordSearch.ts` — `makeCheckWordSearch` (проверка выделенного отрезка по координатам).
- `apps/api/src/features/play/application/finishWordSearch.ts` — `makeFinishWordSearch` (перепроверка массива отрезков, дедупликация, расчёт оценки через `summarizeQuiz`, опциональный `review`).

### Frontend (`apps/web`)
- `apps/web/app/pages/teacher/word-search/new.vue` — тонкий роут Nuxt (`WordSearchEditorPage`).
- `apps/web/app/pages/teacher/word-search/[id].vue` — тонкий роут Nuxt (`WordSearchEditorPage :word-search-id="id"`).
- `apps/web/src/pages/WordSearchEditorPage.vue` — страница ФСД редактора.
- `apps/web/src/entities/word-search/types.ts` — реэкспорт типов из `@nataskium/shared/schemas`.
- `apps/web/src/entities/word-search/newWordSearch.ts` — фабрика черновика `newWordSearchDraft()`.
- `apps/web/src/entities/word-search/wordSearchApi.ts` — CRUD API учителя (`/word-search`).
- `apps/web/src/entities/word-search/wordSearchPlayApi.ts` — Play API ученика (`check`, `finish`).
- `apps/web/src/entities/word-search/index.ts` — публичный API сущности.
- `apps/web/src/widgets/word-search-editor/store.ts` — Pinia store редактора (черновик слов, превью сетки, `seed`, `rebuildGrid`, `applyGeneratedDraft`, `applyInlineGenerated`, сохранение).
- `apps/web/src/widgets/word-search-editor/wordSearchErrors.ts` — маппинг Zod-ошибок в i18n-ключи.
- `apps/web/src/widgets/word-search-editor/components/WordSearchPreviewGrid.vue` — превью сгенерированной сетки с подсветкой размещённых слов и кнопкой «Пересобрать сетку».
- `apps/web/src/widgets/word-search-editor/WordSearchEditor.vue` — главный компонент редактора.
- `apps/web/src/widgets/word-search-editor/index.ts` — публичный API виджета.
- `apps/web/src/widgets/word-search-play/store.ts` — Pinia store игры (сетка, найденные слова с координатами и цветом, состояние выделения, таймер, `checkSelection`, `finish`, `restart`).
- `apps/web/src/widgets/word-search-play/useWordSearchPlayTimer.ts` — подключение `usePlayTimer` из `@/features/play-session`.
- `apps/web/src/widgets/word-search-play/useWordSearchSelection.ts` — composable для Pointer Events (drag + axis snap) и 2-кликового fallback (anchor → end) + вычисление ячеек отрезка.
- `apps/web/src/widgets/word-search-play/components/WordSearchBoard.vue` — игровое поле (mobile-first 375px), счётчик «Найдено X из Y», сетка с `touch-action: none`, кнопка «Завершить».
- `apps/web/src/widgets/word-search-play/components/WordSearchResult.vue` — экран результата (процент, оценка, время, список найденных/ненайденных слов при `showAnswers: true`, кнопка «Пройти ещё раз»).
- `apps/web/src/widgets/word-search-play/WordSearchPlay.vue` — главный компонент игры.
- `apps/web/src/widgets/word-search-play/index.ts` — публичный API виджета.

---

## Files to Modify

### Shared (`packages/shared`)
- `packages/shared/package.json` — добавить export `"./word-search": "./word-search/index.ts"`.
- `packages/shared/schemas/activity.ts` — добавить `'wordsearch'` в `ACTIVITY_KINDS`, экспортировать `WORD_SEARCH_ACTIVITY`.
- `packages/shared/schemas/playActivity.ts` — добавить `playWordSearchResponseSchema` в `playActivityResponseSchema`.
- `packages/shared/schemas/library.ts` — добавить вариант `type: 'wordsearch'` в `libraryThumbnailSchema` (фрагмент сетки 4×4 + `wordCount`, без ответов).
- `packages/shared/schemas/ai.ts` — добавить `wordsearch` в `AI_ITEM_COUNT_BOUNDS`, `aiGenerateInputSchema`, `aiGenerateResponseSchema` (`{ kind: 'wordsearch', title, words: string[] }`).
- `packages/shared/schemas/index.ts` — реэкспортировать схемы и типы из `./wordSearch` и `WORD_SEARCH_ACTIVITY`.
- `packages/shared/routes/gamePages.ts` — добавить `wordsearch: 'word-search'` в `GAME_TYPE_SLUGS`.
- `packages/shared/routes/teacherPages.ts` — добавить `wordsearch` в `TEACHER_PAGE_PATHS`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`.

### Backend (`apps/api`)
- `apps/api/prisma/schema.prisma` — обновить комментарий у `Quiz.type` и `Quiz.questions`.
- `apps/api/src/features/play/types.ts` — добавить `PlayableWordSearch`, `PlayWordSearchSource`.
- `apps/api/src/features/play/application/getPlayActivity.ts` — добавить `toPlayWordSearchResponse` и ветку в `makeGetPlayActivity`.
- `apps/api/src/features/play/presentation/playRoutes.ts` — добавить `POST /:shareToken/word-search/check` и `POST /:shareToken/word-search/finish`.
- `apps/api/src/features/play/index.ts` — экспортировать `makeCheckWordSearch`, `makeFinishWordSearch`, `toPlayWordSearchResponse`, типы.
- `apps/api/src/features/library/presentation/libraryPlayRoutes.ts` — добавить `POST /:number/word-search/check` и `POST /:number/word-search/finish`.
- `apps/api/src/features/library/types.ts` — добавить `LibraryCreateWordSearchCopy`.
- `apps/api/src/features/library/application/takeLibraryQuiz.ts` — добавить `takeWordSearch` и `case WORD_SEARCH_ACTIVITY`.
- `apps/api/src/features/library/infrastructure/libraryRepository.ts` — обновить SQL `CASE` для `questionCount` (`questions->'words'`) и `head` (`questions->'grid'` первые 4 строки) для `WORD_SEARCH_ACTIVITY`.
- `apps/api/src/features/quizzes/infrastructure/quizRepository.ts` — аналогично обновить SQL `CASE` в `listByTeacher` для `WORD_SEARCH_ACTIVITY`.
- `apps/api/src/shared/application/activityThumbnail.ts` — добавить `case WORD_SEARCH_ACTIVITY` в `toActivityThumbnail` (верхний левый фрагмент сетки 4×4 + `wordCount`, без координат слов).
- `apps/api/src/features/ai/application/buildActivityPrompt.ts` — добавить `WORD_SEARCH_SYSTEM_PROMPT` и ветку `case WORD_SEARCH_ACTIVITY`.
- `apps/api/src/features/ai/application/parseActivityOutput.ts` — добавить `parseWordSearchOutput` (с проверкой, что `generateWordSearchLayout` успешно раскладывает слова).
- `apps/api/src/app.ts` — подключить `makeWordSearchRepository`, `makeWordSearchRouter`, `checkWordSearch`, `finishWordSearch`, `createWordSearch` в `takeLibraryQuiz`.

### Frontend (`apps/web`)
- `apps/web/src/entities/activity/activityTypes.ts` — добавить `wordsearch` в `ACTIVITY_TYPES` и `ACTIVITY_COUNT_KEYS`.
- `apps/web/src/entities/activity/GameTypePreview.vue` — добавить SVG-схему `wordsearch` (сетка 4×4 с подсвеченной строкой-капсулой).
- `apps/web/src/entities/activity/ActivityThumbnail.vue` — добавить рендер миниатюры `thumbnail.type === 'wordsearch'` (мини-сетка 4×4 с буквами).
- `apps/web/src/pages/PlayPage.vue` — добавить `WordSearchPlay`, `PlayView`, `intro`, `RULES_KEYS`, `loadView`, `teacherTheme`.
- `apps/web/src/pages/TeacherAiPage.vue` — подключить `useWordSearchEditorStore` и ветку `WORD_SEARCH_ACTIVITY` в `onGenerated`.
- `apps/web/src/widgets/my-activities/useMyActivities.ts` — добавить `wordsearch: wordSearchApi` в `REMOVE_APIS`.
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — добавить `wordsearch` в `HINT_KEYS`.
- `apps/web/src/shared/i18n/locales/ru.ts`, `en.ts`, `de.ts`, `fr.ts` — добавить ключи (`gameTypes.wordsearch`, `play.intro`, `play.rules`, `wordSearchPlay`, `teacher.wordSearchSettings`, `teacher.wordSearchEditor`, `aiForm`).

---

## Steps

### 1. Генератор и валидатор сетки (`packages/shared/word-search/`) [medium]
- Создать `normalize.ts`, `alphabet.ts`, `layout.ts`, `index.ts`.
- **Направления:** `WORD_SEARCH_DIRECTIONS = ['across', 'down', 'diagDownRight', 'diagUpRight'] as const` (при `allowDiagonals: false` используются только `['across', 'down']`).
- **Границы (предлагаемые по умолчанию, см. Open Questions):**
  - `MIN_WORD_SEARCH_WORDS = 3`, `MAX_WORD_SEARCH_WORDS = 12` (или 15)
  - `WORD_SEARCH_WORD_MIN_LENGTH = 3`, `WORD_SEARCH_WORD_MAX_LENGTH = 12`
  - `MIN_WORD_SEARCH_GRID_SIZE = 6`, `MAX_WORD_SEARCH_GRID_SIZE = 12` (или 15)
- **Алгоритм раскладки:**
  1. Нормализовать слова (`splitWordSearchCells`), отсортировать по убыванию длины с лёгким jitter от seeded PRNG (`createSeededRandom(seed)`).
  2. Вычислить стартовый размер квадрата `size = clamp(max(maxWordLen, ceil(sqrt(totalChars * 1.8))), MIN_GRID, MAX_GRID)`.
  3. Для каждого слова искать все допустимые позиции в разрешённых направлениях: допускаются пересечения на совпадающих буквах (бонус к score для компактности), запрещено наложение двух слов в одном направлении и совпадение отрезков.
  4. Пробовать `GENERATION_ATTEMPTS = 16` с разными seed; если не все слова поместились, увеличить `size` на 1 (до `MAX_GRID`) и повторить.
  5. **Заполнение шумом + анти-дубли:** заполнить пустые клетки случайными буквами из `detectAlphabet(words)`. Затем просканировать всю сетку во всех разрешённых направлениях: если какое-либо из загаданных слов образовалось случайно (пересекает хотя бы одну шумовую клетку), заменить букву в этой шумовой клетке на другую из алфавита (несколько проходов).
- **Валидатор `validateWordSearchContent(content)`:** проверяет `width`/`height` в пределах `MIN..MAX`, размеры матрицы `grid` (`height × width`, каждая клетка — 1 буква), вхождение всех `words` в `grid` по их `row/col/direction`, отсутствие дублей слов, соответствие `direction` флагу `allowDiagonals`.
- Написать unit-тесты в `packages/shared/word-search/layout.test.ts`.

### 2. Shared-схемы и роуты (`packages/shared`) [small]
- Создать `packages/shared/schemas/wordSearch.ts` по образцу `crossword.ts`.
  - `wordSearchContentSchema`: `{ width, height, allowDiagonals, showWordList, grid, words }`.
  - `playWordSearchResponseSchema` (публичный ответ ученику): `{ type: 'wordsearch', title, showAnswers, version, timer, introTheme, width, height, grid, wordCount, allowDiagonals, showWordList, wordHints?: string[] }` — **без координат и без слов при `showWordList: false`**.
  - `playWordSearchCheckInputSchema`: `{ version, startRow, startCol, endRow, endCol }`.
  - `playWordSearchCheckResponseSchema`: `{ matched: boolean, wordIndex?: number, word?: string }`.
  - `playWordSearchFinishInputSchema`: `{ version, found: Array<{ startRow, startCol, endRow, endCol }> }`.
  - `playWordSearchFinishResponseSchema`: `{ result: quizResultSchema, review?: Array<{ word: string, found: boolean, row: number, col: number, direction: WordSearchDirection }> }`.
- Обновить `activity.ts`, `playActivity.ts`, `library.ts`, `ai.ts`, `schemas/index.ts`, `routes/gamePages.ts`, `routes/teacherPages.ts`, `package.json`.

### 3. Миграция Prisma (`apps/api/prisma`) [small — HIGH RISK]
- Создать миграцию `add_word_search`:
  - Обновить `quizzes_type_check` (добавить `'wordsearch'`).
  - Добавить `quizzes_wordsearch_questions_check`.
- Обновить комментарий в `apps/api/prisma/schema.prisma`.

### 4. Backend CRUD, Play, Library, AI (`apps/api`) [medium]
- Создать `apps/api/src/features/wordSearch/` (3 слоя: `application/`, `infrastructure/`, `presentation/`).
- Добавить в `apps/api/src/features/play/`:
  - `toPlayWordSearchResponse` в `getPlayActivity.ts`.
  - `checkWordSearch.ts` (принимает выделение в обе стороны вдоль слова; работает независимо от `showAnswers`).
  - `finishWordSearch.ts` (перепроверяет массив отрезков, дедуплицирует по `wordIndex`, считает оценку через `summarizeQuiz`, отдаёт `review` только при `showAnswers === true`).
  - Маршруты в `playRoutes.ts` и `libraryPlayRoutes.ts`.
- Обновить `quizRepository.ts`, `libraryRepository.ts`, `activityThumbnail.ts`, `takeLibraryQuiz.ts`, `buildActivityPrompt.ts`, `parseActivityOutput.ts` и `app.ts`.

### 5. Frontend: сущность, витрина, кабинет и локали (`apps/web`) [medium]
- Создать `src/entities/word-search/`.
- Обновить `entities/activity/`, `my-activities/useMyActivities.ts`, `ActivitySettings.vue`.
- Добавить переводы во все 4 локали (`ru.ts`, `en.ts`, `de.ts`, `fr.ts`).

### 6. Frontend: редактор учителя (`widgets/word-search-editor`) [medium]
- Создать Pinia store `store.ts`, `WordSearchEditor.vue`, `WordSearchPreviewGrid.vue`, `WordSearchEditorPage.vue` и роуты `new.vue` / `[id].vue`, подключить в `TeacherAiPage.vue`.

### 7. Frontend: игра на странице задания (`widgets/word-search-play`) [large]
- Создать Pinia store `store.ts`, `useWordSearchSelection.ts` (Pointer Events drag + axis snap + 2-кликовый fallback), `WordSearchBoard.vue` (mobile-first 375px, `touch-action: none`), `WordSearchResult.vue`, `WordSearchPlay.vue`.
- Подключить `WordSearchPlay` в `src/pages/PlayPage.vue`.

---

## Risks & Edge Cases
- **Prisma миграция (HIGH RISK):** необратима; проверить CHECK-ограничения на `db-test` до применения на prod.
- **Свайп vs скролл на 375px:** `touch-action: none` на сетке отключает нативный скролл внутри неё, поэтому сетка должна полностью помещаться в 375px без горизонтального скролла (рекомендуем `MAX_WORD_SEARCH_GRID_SIZE = 12`).
- **Случайные дубли в шуме:** короткие слова (3 буквы) могут сложиться среди шумовых букв — обязательна пост-проверка в генераторе.
- **Направление проведения пальца:** `checkWordSearch` и `finishWordSearch` принимают оба порядка концов отрезка `(start, end)` и `(end, start)`.
- **Локали в Docker:** после правки локалей нужен `docker restart nataskium-web-1`.
- **Новые зависимости:** 0.

---

## Open Questions
1. **Макс. размер сетки и длина слова:** фиксируем `3–12` букв и сетку до `12×12` (100% влезает в 375px без скролла), или нужны более длинные слова (до 14–15) со скроллом?
2. **Количество слов в задании:** `3–12` или `3–15`?
3. **Диагонали:** нужен ли в редакторе UI-переключатель «Разрешить слова по диагонали» уже в v1 (по умолчанию выкл.), или только поле `allowDiagonals: false` в схеме?
4. **Список слов:** нужен ли в редакторе UI-переключатель «Показывать список слов» (по умолчанию выкл.), или только поле `showWordList: false` в схеме?
5. **AI-генерация:** включаем `wordsearch` в AI-генератор сразу в рамках этой фичи?
6. **Оценивание:** процент считается строго как `найденные / всего` (ошибочные выделения не снижают оценку)?
