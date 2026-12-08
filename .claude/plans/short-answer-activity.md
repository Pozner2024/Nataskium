# Plan: Short Answer Activity (`shortanswer`)

## Goal
Добавить новый отдельный тип задания «Короткий ответ» (`shortanswer` / `short-answer`) через все слои (БД, `packages/shared`, `apps/api`, `apps/web`), где ученик вводит 1–2 слова в ответ на вопрос (с опциональной картинкой), а сервер проверяет ответ с допуском опечаток по Дамерау-Левенштейну и синонимов без сохранения результатов ученика.

## Naming Convention
По аналогии с существующими типами (`truefalse` → `true-false`, `fillblanks` → `fill-blanks`, `rankorder` → `rank-order`):
- Ключ в БД и `ACTIVITY_KINDS`: `shortanswer` (`SHORT_ANSWER_ACTIVITY`)
- URL slug (`GAME_TYPE_SLUGS`) и маршруты: `short-answer`
- Кабинет API: `/api/short-answer`
- Игра API: `/api/play/:shareToken/short-answer/check`, `/api/play/:shareToken/short-answer/finish` (и зеркальные `/api/library/play/:number/short-answer/{check,finish}`)
- Страницы учителя: `/teacher/short-answer/new`, `/teacher/short-answer/:id`
- Страница типа: `/games/short-answer`
- Слайсы фронтенда: `entities/short-answer`, `widgets/short-answer-editor`, `widgets/short-answer-play`
- Фича бэкенда: `apps/api/src/features/shortAnswer`

*(Почему `shortanswer`, а не `openanswer`: в международном EdTech `Short answer` означает краткий автопроверяемый ответ 1–2 слова, тогда как `Open answer` ассоциируется с развёрнутым эссе с ручной проверкой.)*

## Files to Modify

### Database (`apps/api/prisma`)
- `apps/api/prisma/schema.prisma` — обновить комментарий у `Quiz.type` и `Quiz.questions` (описание формата `shortanswer`)

### Shared (`packages/shared`)
- `packages/shared/package.json` — добавить экспорт `"./short-answer": "./short-answer/index.ts"`
- `packages/shared/schemas/activity.ts` — добавить `'shortanswer'` в `ACTIVITY_KINDS` и экспортировать `SHORT_ANSWER_ACTIVITY`
- `packages/shared/schemas/playActivity.ts` — добавить `playShortAnswerResponseSchema` в `playActivityResponseSchema`
- `packages/shared/schemas/library.ts` — добавить ветку `shortanswer` в `libraryThumbnailSchema` (без правильных ответов)
- `packages/shared/schemas/ai.ts` — добавить `AI_SHORT_ANSWER_MAX_QUESTIONS`, запись в `AI_ITEM_COUNT_BOUNDS`, ветки в `aiGenerateInputSchema` и `aiGenerateResponseSchema`
- `packages/shared/schemas/index.ts` — реэкспортировать константы, схемы и типы из `./shortAnswer` и `SHORT_ANSWER_ACTIVITY`
- `packages/shared/routes/gamePages.ts` — добавить `shortanswer: 'short-answer'` в `GAME_TYPE_SLUGS`
- `packages/shared/routes/teacherPages.ts` — добавить `shortanswer` в `TEACHER_PAGE_PATHS`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`

### Backend (`apps/api`)
- `apps/api/src/app.ts` — подключить `shortAnswer` (репозиторий, транзакция с `quizImages`, роутер), `play` (`getPlayActivity`, `checkShortAnswer`, `finishShortAnswer`), `library` (`takeLibraryQuiz`, `libraryPlayRouter`)
- `apps/api/src/shared/application/activityThumbnail.ts` — добавить ветку `case SHORT_ANSWER_ACTIVITY` в `toActivityThumbnail`
- `apps/api/src/features/play/types.ts` — добавить `PlayableShortAnswer`, `PlayShortAnswerSource`
- `apps/api/src/features/play/application/getPlayActivity.ts` — добавить `toPlayShortAnswerResponse` и ветку загрузки в `makeGetPlayActivity`
- `apps/api/src/features/play/presentation/playRoutes.ts` — добавить `POST /:shareToken/short-answer/check` и `POST /:shareToken/short-answer/finish`
- `apps/api/src/features/play/index.ts` — экспортировать новые use-cases, `toPlayShortAnswerResponse` и типы
- `apps/api/src/features/library/types.ts` — добавить `LibraryCreateShortAnswerCopy`
- `apps/api/src/features/library/presentation/libraryPlayRoutes.ts` — добавить `POST /:number/short-answer/check` и `POST /:number/short-answer/finish`
- `apps/api/src/features/library/application/takeLibraryQuiz.ts` — добавить `parseShortAnswerCopySource`, `remapShortAnswerImages`, `takeShortAnswer` и `case SHORT_ANSWER_ACTIVITY`
- `apps/api/src/features/ai/application/buildActivityPrompt.ts` — добавить `SHORT_ANSWER_SYSTEM_PROMPT` и `case SHORT_ANSWER_ACTIVITY`
- `apps/api/src/features/ai/application/parseActivityOutput.ts` — добавить `parseShortAnswerOutput` и ветку для `SHORT_ANSWER_ACTIVITY`

### Frontend (`apps/web`)
- `apps/web/src/entities/activity/activityTypes.ts` — добавить `shortanswer` в `ACTIVITY_TYPES` и `ACTIVITY_COUNT_KEYS`
- `apps/web/src/entities/activity/GameTypePreview.vue` — добавить SVG-схему для `shortanswer` и `case 'shortanswer'`
- `apps/web/src/entities/activity/ActivityThumbnail.vue` — добавить превью для `shortanswer` (вопрос + опциональная картинка + заглушка поля ввода, без ответа) и `case 'shortanswer'`
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — добавить `shortanswer` в `HINT_KEYS`
- `apps/web/src/widgets/my-activities/useMyActivities.ts` — добавить `shortanswer: shortAnswerApi` в `REMOVE_APIS`
- `apps/web/src/pages/PlayPage.vue` — добавить `shortanswer` в `PlayView`, `intro`, `RULES_KEYS`, `loadView`, `teacherTheme` и `<ShortAnswerPlay>` в шаблон
- `apps/web/src/pages/TeacherAiPage.vue` — добавить обработку `result.kind === SHORT_ANSWER_ACTIVITY` с записью черновика в `useShortAnswerEditorStore`
- `apps/web/src/shared/i18n/locales/ru.ts` — переводы (`gameTypes.shortanswer`, `aiForm.*`, `play.intro.*`, `play.rules.shortAnswer`, `play.shortAnswer.*`, `teacher.shortAnswerEditor.*`, `teacher.shortAnswerSettings.*`)
- `apps/web/src/shared/i18n/locales/en.ts` — те же ключи (English)
- `apps/web/src/shared/i18n/locales/de.ts` — те же ключи (Deutsch)
- `apps/web/src/shared/i18n/locales/fr.ts` — те же ключи (Français)

## Files to Create

### Database (`apps/api/prisma`)
- `apps/api/prisma/migrations/<timestamp>_add_short_answer_activity/migration.sql` — обновление `quizzes_type_check` и добавление `quizzes_shortanswer_questions_check`

### Shared (`packages/shared`)
- `packages/shared/short-answer/matchAnswer.ts` — нормализация, токенизация, расстояние Дамерау-Левенштейна (OSA) и проверка ответа
- `packages/shared/short-answer/matchAnswer.test.ts` — подробные unit-тесты алгоритма и всех edge cases
- `packages/shared/short-answer/index.ts` — публичный экспорт модуля
- `packages/shared/schemas/shortAnswer.ts` — константы, Zod-схемы (`shortAnswerQuestionSchema`, `shortAnswerInputSchema`, `shortAnswerResponseSchema`, `playShortAnswerResponseSchema`, `playShortAnswerCheckInputSchema`, `playShortAnswerCheckResponseSchema`, `playShortAnswerFinishInputSchema`, `playShortAnswerFinishResponseSchema`)

### Backend (`apps/api`)
- `apps/api/src/features/shortAnswer/types.ts`
- `apps/api/src/features/shortAnswer/application/shortAnswerErrors.ts`
- `apps/api/src/features/shortAnswer/application/shortAnswerImages.ts` — `collectImageIds`, `syncShortAnswerImages`, `discardImages` (паттерн `rankOrderImages.ts`)
- `apps/api/src/features/shortAnswer/application/getShortAnswer.ts`
- `apps/api/src/features/shortAnswer/application/createShortAnswer.ts`
- `apps/api/src/features/shortAnswer/application/updateShortAnswer.ts`
- `apps/api/src/features/shortAnswer/application/deleteShortAnswer.ts`
- `apps/api/src/features/shortAnswer/infrastructure/shortAnswerRepository.ts`
- `apps/api/src/features/shortAnswer/presentation/shortAnswerRoutes.ts`
- `apps/api/src/features/shortAnswer/index.ts`
- `apps/api/src/features/play/application/checkShortAnswer.ts`
- `apps/api/src/features/play/application/finishShortAnswer.ts`
- `apps/api/src/features/play/application/gradeShortAnswer.ts` — чистая функция оценки массива ответов (как `gradeTrueFalse.ts`)

### Frontend (`apps/web`)
- `apps/web/src/entities/short-answer/types.ts`
- `apps/web/src/entities/short-answer/newShortAnswer.ts`
- `apps/web/src/entities/short-answer/shortAnswerApi.ts`
- `apps/web/src/entities/short-answer/shortAnswerPlayApi.ts`
- `apps/web/src/entities/short-answer/index.ts`
- `apps/web/src/widgets/short-answer-editor/store.ts` — Pinia store (необходим для `applyGeneratedDraft` при переходе с `/teacher/ai` и управления состоянием картинок)
- `apps/web/src/widgets/short-answer-editor/components/QuestionCard.vue` — карточка вопроса (текст, `ImageField`, основной ответ, список синонимов до 3 шт., кнопки управления)
- `apps/web/src/widgets/short-answer-editor/ShortAnswerEditor.vue` — главный виджет редактора (mobile-first, `GroupSelect`, `AiInlineGenerator`, `ActivitySettings`)
- `apps/web/src/widgets/short-answer-editor/index.ts`
- `apps/web/src/widgets/short-answer-play/store.ts` — Pinia store (состояние прохождения, таймер, epoch/inflight, check/finish, review)
- `apps/web/src/widgets/short-answer-play/useShortAnswerPlayTimer.ts` — обвязка таймера (как `useQuizPlayTimer.ts` / `useTrueFalsePlayTimer.ts`)
- `apps/web/src/widgets/short-answer-play/components/ShortAnswerQuestion.vue` — экран вопроса (текст, картинка, поле ввода, кнопка «Ответить» / Enter, обратная связь и эталонный ответ при ошибке)
- `apps/web/src/widgets/short-answer-play/components/ShortAnswerResult.vue` — итоговый экран (процент, оценка, время, разбор `review` при `showAnswers = true`)
- `apps/web/src/widgets/short-answer-play/ShortAnswerPlay.vue` — главный виджет игры
- `apps/web/src/widgets/short-answer-play/index.ts`
- `apps/web/src/pages/ShortAnswerEditorPage.vue` — страница ФСД редактора
- `apps/web/app/pages/teacher/short-answer/new.vue` — тонкий Nuxt-роут создания
- `apps/web/app/pages/teacher/short-answer/[id].vue` — тонкий Nuxt-роут редактирования

## Steps

### 1. Алгоритм нормализации и сравнения в `packages/shared/short-answer` [medium]
Слой: `packages/shared/short-answer/`. Без сторонних библиотек.
- `normalizeShortAnswer(raw: string): string`:
  - `raw.normalize('NFC').trim().toLowerCase()`
  - замена `ё` → `е`, типографских апострофов `['’ʼ]` → `'`, Unicode-минуса `−` → `-`
  - обрезка пунктуации по краям, **сохраняя** ведущий `-` перед цифрой (чтобы `-5` не превращался в `5`)
  - схлопывание пробелов `\s+` → `' '`
- `tokenizeShortAnswer(normalized: string): string[]`:
  - разбиение внутренних дефисов между буквами (`(?<=\p{L})[-‐‑–—]+(?=\p{L})/gu` → `' '`), чтобы `Санкт-Петербург` и `Санкт Петербург` совпадали
  - разбиение по пробелу, очистка краевой пунктуации у каждого токена (с сохранением ведущего `-` перед цифрой), отбрасывание пустых токенов
- `damerauLevenshtein(a: string, b: string): number`:
  - алгоритм OSA (Optimal String Alignment) по массиву code points (`[...a]`, `[...b]`), транспозиция соседних символов = 1
- `maxTyposForWord(word: string): number`:
  - содержит цифру (`/\p{N}/u`) или длина `<= 4` → `0`
  - длина `5..8` → `1`
  - длина `>= 9` → `2`
- `isShortAnswerMatch(studentInput: string, acceptedAnswers: readonly string[]): boolean`:
  - пустой ввод / только пунктуация → `false`
  - сравнение с каждым вариантом из `acceptedAnswers` (основной + синонимы): разное число токенов → несовпадение; иначе каждый токен сравнивается с соответствующим эталонным токеном с порогом `maxTyposForWord(expectedToken)`
- Покрыть `matchAnswer.test.ts`: кириллица (`ё`/`е`), латиница, немецкие умлауты (`ä`/`ö`/`ü`/`ß`), французские диакритики (`é`, NFC vs NFD), краевая пунктуация, лишние пробелы, 1 и 2 слова, дефисы (`Санкт-Петербург` ↔ `Санкт Петербург`), числа и отрицательные числа (`-5` vs `5`, `H2O` vs `H3O`), граничные длины 4/5/8/9, перестановки букв (транспозиции), разное число слов, пустой ввод, синонимы.

### 2. Схемы, роуты и экспорты в `packages/shared` [medium]
Слой: `packages/shared/schemas/`, `packages/shared/routes/`.
- В `schemas/activity.ts`: добавить `SHORT_ANSWER_ACTIVITY = 'shortanswer'`.
- Создать `schemas/shortAnswer.ts`:
  - Константы: `MIN_SHORT_ANSWER_QUESTIONS = 1`, `MAX_SHORT_ANSWER_QUESTIONS = 50`, `SHORT_ANSWER_QUESTION_MAX_LENGTH = 200`, `SHORT_ANSWER_TEXT_MAX_LENGTH = 60`, `SHORT_ANSWER_MAX_WORDS = 2`, `MIN_SHORT_ANSWER_VARIANTS = 1`, `MAX_SHORT_ANSWER_VARIANTS = 2` (1 основной + до 1 синонима), `SHORT_ANSWER_STUDENT_INPUT_MAX_LENGTH = 120`.
  - `shortAnswerVariantSchema`: `requiredText(SHORT_ANSWER_TEXT_MAX_LENGTH)` + проверка `1..2` слова (`split(/\s+/).length <= 2`) + непустой результат после `tokenizeShortAnswer` (отсекает ответы из одной пунктуации вроде `"..."`).
  - `shortAnswerQuestionSchema`: `{ text: requiredText(200, true), imageId: imageIdSchema.nullable().default(null), answers: z.array(shortAnswerVariantSchema).min(1).max(2) }` + `superRefine` на уникальность ответов внутри вопроса (по нормализованному ключу).
  - `shortAnswerQuestionsSchema`: массив `1..50` + `superRefine` на уникальность `imageId` внутри задания (повторяющиеся тексты вопросов разрешены, как в `quiz` — например, разные картинки с одинаковым вопросом).
  - `shortAnswerInputSchema`: общие настройки из `quizInputSchema.pick({ title, showAnswers, gradingScale, group, timer, introTheme })` + `questions`.
  - `shortAnswerResponseSchema`: ответ кабинета с `imageUrl` у каждого вопроса (как в `rankOrderResponseSchema`).
  - `playShortAnswerResponseSchema` (`.strict()`): `{ type: 'shortanswer', title, showAnswers, version, timer, introTheme, questions: [{ text, imageUrl }] }` — строго без `answers` и без `imageId`.
  - `playShortAnswerCheckInputSchema`: `{ version, questionIndex, answer: z.string().trim().min(1).max(120) }`.
  - `playShortAnswerCheckResponseSchema`: `{ correct: boolean, correctAnswer: string }`.
  - `playShortAnswerFinishInputSchema`: `{ version, answers: z.array(z.string().max(120).nullable()).max(50) }`.
  - `playShortAnswerFinishResponseSchema`: `{ result: quizResultSchema, review: z.array(z.object({ correct: z.boolean(), correctAnswer: z.string() })).max(50).optional() }`.
- Обновить `playActivity.ts`, `library.ts` (`libraryThumbnailSchema` — `{ type: 'shortanswer', text, imageUrl }`), `ai.ts` (`AI_SHORT_ANSWER_MAX_QUESTIONS = 10`), `schemas/index.ts`, `routes/gamePages.ts`, `routes/teacherPages.ts`, `package.json`.

### 3. Миграция БД (`apps/api/prisma`) — HIGH RISK [small]
Слой: БД / Prisma.
- **Перед созданием миграции:** проверить точное имя существующего ограничения `quizzes_type_check` в последней миграции (`rankorder`).
- Создать миграцию `add_short_answer_activity`:
  - `ALTER TABLE quizzes DROP CONSTRAINT quizzes_type_check;`
  - `ALTER TABLE quizzes ADD CONSTRAINT quizzes_type_check CHECK (type IN ('quiz', 'matching', 'truefalse', 'fillblanks', 'groupsort', 'anagram', 'flippairs', 'crossword', 'wordsearch', 'rankorder', 'shortanswer'));`
  - `ALTER TABLE quizzes ADD CONSTRAINT quizzes_shortanswer_questions_check CHECK (type <> 'shortanswer' OR (jsonb_typeof(questions) = 'array' AND jsonb_array_length(questions) BETWEEN 1 AND 50));`
- Обновить комментарии в `schema.prisma`.
- Убедиться, что raw SQL в `quizRepository.listByTeacher` и `libraryRepository.list` корректно обрабатывает `shortanswer` через ветку `jsonb_typeof(questions) = 'array'` (новых веток SQL не требуется).

### 4. Backend: кабинетный CRUD `apps/api/src/features/shortAnswer` [medium]
Слой: `apps/api` (3 слоя: application / infrastructure / presentation, по образцу `features/rankOrder/`).
- По одному файлу на операцию в `application/`:
  - `getShortAnswer.ts`, `createShortAnswer.ts`, `updateShortAnswer.ts`, `deleteShortAnswer.ts`
  - `shortAnswerImages.ts` (`collectImageIds`, `syncShortAnswerImages`, `discardImages`), `shortAnswerErrors.ts`
- `infrastructure/shortAnswerRepository.ts`: `makeShortAnswerRepository(prisma)` — фильтрация строго по `type: SHORT_ANSWER_ACTIVITY` и `teacherId`, soft delete через `deletedAt`.
- `presentation/shortAnswerRoutes.ts`: `SHORT_ANSWER_ROUTES_BASE_PATH = '/api/short-answer'`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` с `requireAuth` и общими `teacherActivityLimiters`.
- Размер тела: ~50 вопросов с короткими ответами и 1 `imageId` на вопрос укладываются в стандартные 100 КБ (`defaultBodyLimit`), отдельный лимит как у `quiz` не требуется.

### 5. Backend: игра (`/api/play` и `/api/library/play`), превью, «Взять себе» и AI [medium]
Слой: `apps/api/src/features/{play,library,ai}` + `shared/application` + `app.ts`.
- `play/application/getPlayActivity.ts`: `toPlayShortAnswerResponse(activity, imageUrl)` без `answers` и `imageId`; ветка в `makeGetPlayActivity`.
- `play/application/checkShortAnswer.ts`: проверяет `showAnswers === true` (иначе 404), `version` (иначе 409), `questionIndex` в границах (иначе 400); вызывает `isShortAnswerMatch(input.answer, question.answers)` и возвращает `{ correct, correctAnswer: question.answers[0] }`.
- `play/application/gradeShortAnswer.ts` + `finishShortAnswer.ts`: проверяет `version` (409) и `answers.length === questions.length` (400); `null` или пустая строка → 0 баллов, иначе `isShortAnswerMatch` → `QUESTION_POINTS` (60) или 0; `summarizeQuiz(..., gradingScale)`; при `showAnswers === true` возвращает `review` с `{ correct, correctAnswer: question.answers[0] }`. Ничего не сохраняется в БД.
- `playRoutes.ts` и `libraryPlayRoutes.ts`: маршруты `/:shareToken/short-answer/{check,finish}` и `/:number/short-answer/{check,finish}` под общими лимитерами `check`/`finish` и с порядком проверок ADR-0019 (сначала тело 400, потом поиск токена/номера 404).
- `shared/application/activityThumbnail.ts`: `case SHORT_ANSWER_ACTIVITY` → `{ type: 'shortanswer', text: clipText(question.text), imageUrl }` (без `answers`).
- `library/application/takeLibraryQuiz.ts`: `parseShortAnswerCopySource`, `remapShortAnswerImages`, `takeShortAnswer` (копирование картинок в S3 с новыми UUID и откатом `discardCopies` при сбое, как в `takeRankOrder` / `takeFlipPairs`, создание непубличной копии `isPublic: false`).
- `ai/application/buildActivityPrompt.ts` и `parseActivityOutput.ts`: системный промпт (вопрос + 1–2-словный ответ + при необходимости 1–2 синонима, защита `<teacher_topic>`) и парсер с дедупликацией и валидацией `aiGenerateResponseSchema`.
- `app.ts`: связать все зависимости в composition root.

### 6. Frontend: сущность, реестры, превью и навигация [small]
Слой: `apps/web/src/entities/`, `features/`, `widgets/my-activities`, `pages/`.
- Создать `entities/short-answer/` (`shortAnswerApi`, `shortAnswerPlayApi`, `newShortAnswer`, `types`, `index.ts`).
- Обновить `entities/activity/activityTypes.ts` (иконка, цвет, `ACTIVITY_COUNT_KEYS`).
- Обновить `entities/activity/GameTypePreview.vue` (SVG-схема вопроса с полем ввода).
- Обновить `entities/activity/ActivityThumbnail.vue` (миниатюра вопроса + опциональная картинка + заглушка текстового поля).
- Обновить `features/activity-settings/ActivitySettings.vue` (`HINT_KEYS`).
- Обновить `widgets/my-activities/useMyActivities.ts` (`REMOVE_APIS`).
- Обновить `pages/TeacherAiPage.vue` (обработка сгенерированного черновика `shortanswer`).

### 7. Frontend: редактор (`widgets/short-answer-editor` + страницы кабинета) [large]
Слой: `apps/web/src/widgets/short-answer-editor/`, `src/pages/`, `app/pages/`.
- **Mobile-first only** (проверка на 375px; без `@include tablet`/`@include desktop`, пока не запрошено).
- `store.ts` (Pinia store — нужен для передачи черновика из `/teacher/ai` и управления состоянием картинок):
  - `activity`, `loadStatus`, `isDirty`, CRUD вопросов, перемещение вверх/вниз, добавление/удаление синонима (макс. 1 синоним → 2 ответа всего), управление `imageUrl`/`sourceFile` (паттерн `rank-order-editor/store.ts`), `applyGeneratedDraft`, `applyInlineGenerated`.
- `components/QuestionCard.vue`:
  - текст вопроса (`textarea`, `maxlength = 200`)
  - опциональная картинка через существующий `ImageField` (переиспользование загрузки и кропа `QuizImage`)
  - обязательное поле «Правильный ответ» (1–2 слова)
  - опциональный синоним с кнопкой «Добавить синоним» (показывается, если синоним ещё не добавлен) и кнопкой удаления синонима
  - понятные inline-ошибки валидации по каждому полю
- `ShortAnswerEditor.vue`: название, `GroupSelect`, `AiInlineGenerator` (`kind="shortanswer"`), список `QuestionCard`, кнопка добавления вопроса (до 50), `ActivitySettings` (`kind="shortanswer"`), сохранение, уведомление с копированием ссылки и «Попробовать».
- Страница `src/pages/ShortAnswerEditorPage.vue` и тонкие Nuxt-роуты `app/pages/teacher/short-answer/new.vue`, `app/pages/teacher/short-answer/[id].vue`.

### 8. Frontend: проигрыватель (`widgets/short-answer-play` + `PlayPage`) [large]
Слой: `apps/web/src/widgets/short-answer-play/`, `src/pages/PlayPage.vue`.
- `store.ts` (Pinia store — обязателен для сессии игры, таймера, паузы, `epoch`/`inflight`, навигации по прошлым вопросам):
  - хранит `questions`, `current`, `viewing`, `answers: (string | null)[]`, `checked: ({ correct: boolean; correctAnswer: string } | null)[]`, `phase: 'question' | 'feedback' | 'result'`, `result`, `review`, `timer`, `startedAt`, `timedOut`, `elapsedSeconds`.
  - при `showAnswers = true`: `submit()` шлёт `shortAnswerPlayApi.check(...)`, переводит в `phase = 'feedback'`, сохраняет результат в `checked[index]` и запускает автопереход по таймеру к следующему вопросу / финишу (как в `quiz`/`truefalse`).
  - при `showAnswers = false`: `submit()` сразу переходит к следующему вопросу (или вызывает `finish()` на последнем).
  - при истечении таймера (`expire()`): неотвеченные вопросы остаются `null`, отправляется `finish()`.
- `components/ShortAnswerQuestion.vue`:
  - `EntranceCard`, `PlayTimerPortal` + `PlayTimer`
  - текст вопроса + опциональная картинка (`imageUrl`)
  - `<form @submit.prevent>` с `<input type="text" autocomplete="off" spellcheck="false">` (`font-size: 16px` против зума на iOS Safari) и кнопкой «Ответить»
  - блок обратной связи при `showAnswers = true` (зелёный / оранжевый статус, звук `playSound('correct' | 'wrong')`, `aria-live="polite"`, показ основного эталонного ответа при ошибке) с автопереходом по таймеру
  - навигация стрелками `‹` / `›` для просмотра ранее отвеченных вопросов (стрелки игнорируются, когда фокус в `<input>`)
- `components/ShortAnswerResult.vue`: процент, оценка (если включена шкала), число верных из общего, время (при секундомере), кнопка «Пройти ещё раз», список разбора `review` (если `showAnswers = true`).
- `ShortAnswerPlay.vue` и подключение в `PlayPage.vue`.

### 9. Локализация (`ru`, `en`, `de`, `fr`) [medium]
Слой: `apps/web/src/shared/i18n/locales/*.ts`.
- Добавить все ключи во все 4 файла локалей.
- После правки локалей в Docker dev выполнить `docker restart nataskium-web-1` (HMR их не подхватывает).

### 10. Тестирование (по сигналу пользователя) [medium]
- Unit-тесты: `packages/shared/short-answer/matchAnswer.test.ts`, тесты Zod-схем, unit-тесты `checkShortAnswer`, `finishShortAnswer`, `toActivityThumbnail`, `parseActivityOutput`.
- Интеграционные тесты API (`apps/api/tests/integration/`): CRUD, изоляция учителя (404 на чужое), привязка/очистка картинок, `play` (`GET` без ответов, `check` 404 при `showAnswers = false`, `finish` с оценками и опечатками/синонимами, 409 при смене `version`), библиотека и «Взять себе» с копированием картинок.
- Проверка `npm run lint` и `typecheck` по всем workspace.

## Risks & Edge Cases
- **HIGH RISK — Prisma миграция:** изменение `quizzes_type_check` и добавление `quizzes_shortanswer_questions_check` необратимо в проде; сверить точное имя констрейнта перед миграцией и прогнать интеграционные тесты на `db-test`.
- **Безопасность (утечка ответов):** `playShortAnswerResponseSchema` и `libraryThumbnailSchema` должны быть `.strict()` и не включать `answers` / `imageId`; `check` при `showAnswers = false` обязан возвращать 404; `review` в `finish` возвращается только при `showAnswers = true`.
- **Принятый риск (как в ADR-0013 / ADR-0016):** при `showAnswers = false` сервер без состояния, перепрохождения не ограничены (подбор через `finish` ограничен rate limiter 120/мин по IP). Результаты учеников нигде не сохраняются.
- **Изоляция данных и картинки:** при «Взять себе» из библиотеки каждая картинка получает новый UUID и копию файла в S3 (удаление аккаунта автора не ломает копию другого учителя); при ошибке копирования выполняется `discardCopies`.
- **Edge cases алгоритма сравнения:**
  - Отрицательные числа (`-5` vs `5`): ведущий минус перед цифрой сохраняется и не обрезается как пунктуация.
  - Дефисные составные слова (`Санкт-Петербург` vs `Санкт Петербург`): внутренний дефис между буквами приравнивается к пробелу.
  - Типографские апострофы на iOS (`d’Artagnan` vs `d'Artagnan`): нормализуются к `'`.
  - Слова с цифрами (`H2O`, `1945`, `3.14`): строгое совпадение (0 ошибок).
  - Короткие слова (1–4 символа): строгое совпадение (0 ошибок), длина считается по эталонному слову в Unicode code points.
  - Разное число слов у ученика и в эталоне (`новый` vs `новый год`) или ввод только из пунктуации (`...`) → `false`.
  - Валидация в редакторе: разрешить одинаковый текст вопроса у разных карточек (например, вопросы с разными картинками), но запрещать дубликаты `imageId` внутри задания и дубликаты синонимов внутри одного вопроса.
- **Новые зависимости:** не требуются (алгоритм Дамерау-Левенштейна ~30 строк собственного кода).
- **Персональные данные:** не добавляются; данные учеников не хранятся.
- **Анимации Ната (`src/shared/nat/`):** не затрагиваются.
- **Изменения `packages/shared`:** затрагивают и `apps/api`, и `apps/web` — все потребители перечислены в секции «Files to Modify».

## Resolved Decisions
1. **Имя типа:** `shortanswer` (`short-answer`).
2. **Переход на следующий вопрос при `showAnswers = true`:** автопереход по таймеру (как в `quiz`/`truefalse`).
3. **Дефисы в словах:** `Санкт-Петербург` и `Санкт Петербург` равны, слитное `санктпетербург` — нет.
4. **Лимиты:** максимум `50` вопросов (для AI — `10`) и до `1` синонима (итого `1..2` допустимых варианта на вопрос).
