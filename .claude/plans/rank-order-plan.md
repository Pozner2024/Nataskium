# План: Игра «Расставь по порядку» (`rankorder` / `rank-order`)

## Цель
Реализовать новый тип интерактивного задания **«Расставь по порядку»** (`rankorder`, URL-slug `rank-order`) без оценивания, с опциональными картинками карточек (`QuizImage`), серверной проверкой позиций, поддержкой библиотеки («Взять себе» с копированием картинок), AI-генерацией и mobile-first интерфейсом (375px).

---

## Затрагиваемые файлы

### `packages/shared` (изменить)
- `packages/shared/schemas/activity.ts` — добавить `'rankorder'` в `ACTIVITY_KINDS` и экспортировать константу `RANK_ORDER_ACTIVITY`.
- `packages/shared/schemas/playActivity.ts` — добавить `playRankOrderResponseSchema` в `playActivityResponseSchema`.
- `packages/shared/schemas/library.ts` — добавить ветку `rankorder` в `libraryThumbnailSchema` (`prompt`, `startLabel`, `endLabel`, `itemCount`).
- `packages/shared/schemas/ai.ts` — добавить `rankorder` в `AI_ITEM_COUNT_BOUNDS`, `aiGenerateInputSchema`, `aiGenerateResponseSchema`.
- `packages/shared/schemas/index.ts` — реэкспортировать константы, схемы и типы из `./rankOrder` и `RANK_ORDER_ACTIVITY`.
- `packages/shared/routes/gamePages.ts` — добавить `rankorder: 'rank-order'` в `GAME_TYPE_SLUGS`.
- `packages/shared/routes/teacherPages.ts` — добавить `rankorder: { new: '/teacher/rank-order/new', edit: (id) => ... }` в `TEACHER_PAGE_PATHS`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`.

### `packages/shared` (создать)
- `packages/shared/schemas/rankOrder.ts` — константы границ (`MIN_RANK_ORDER_ITEMS = 3`, `MAX_RANK_ORDER_ITEMS = 10`, `RANK_ORDER_PROMPT_MAX_LENGTH = 200`, `RANK_ORDER_LABEL_MAX_LENGTH = 40`, `RANK_ORDER_ITEM_TEXT_MAX_LENGTH = 120`), `rankOrderKey`, схемы `rankOrderItemSchema`, `rankOrderItemsSchema`, `rankOrderContentSchema`, `rankOrderInputSchema`, `rankOrderResponseItemSchema`, `rankOrderResponseSchema`, `playRankOrderItemSchema`, `playRankOrderResponseSchema`, `playRankOrderCheckInputSchema`, `playRankOrderCheckResponseSchema` и типы.

---

### `apps/api` (изменить)
- `apps/api/prisma/schema.prisma` — обновить комментарий у `Quiz.type` и `Quiz.questions`.
- `apps/api/src/app.ts` — composition root: подключить `rankOrderRepository`, `rankOrderTransaction`, `makeRankOrderRouter`, добавить `rankOrder` в `makeGetPlayActivity`, `checkRankOrder` в `play` (и тем самым в `makePlayRouter` и `makeLibraryPlayRouter`), `createRankOrder` в `makeTakeLibraryQuiz`.
- `apps/api/src/features/quizzes/infrastructure/quizRepository.ts` — в SQL `listByTeacher` добавить ветки `WHEN type = ${RANK_ORDER_ACTIVITY}` для `questionCount` (`jsonb_array_length(questions->'items')`) и `head` (метаданные без карточек).
- `apps/api/src/features/library/infrastructure/libraryRepository.ts` — аналогичные ветки `WHEN q.type = ${RANK_ORDER_ACTIVITY}` в SQL `list` для `questionCount` и `head`.
- `apps/api/src/shared/application/activityThumbnail.ts` — добавить `case RANK_ORDER_ACTIVITY` в `toActivityThumbnail`.
- `apps/api/src/features/library/types.ts` — добавить `LibraryCreateRankOrderCopy`.
- `apps/api/src/features/library/application/takeLibraryQuiz.ts` — добавить `parseRankOrderCopySource`, `remapRankOrderImages`, `takeRankOrder` и ветку `case RANK_ORDER_ACTIVITY`.
- `apps/api/src/features/play/types.ts` — добавить `PlayableRankOrder`, `PlayRankOrderSource`.
- `apps/api/src/features/play/application/getPlayActivity.ts` — добавить `toPlayRankOrderResponse` (с гарантированным перемешиванием, не совпадающим с правильным порядком) и ветку поиска в `makeGetPlayActivity`.
- `apps/api/src/features/play/presentation/playRoutes.ts` — добавить `checkRankOrder` и маршрут `POST /:shareToken/rank-order/check` под `deps.limiters.check`.
- `apps/api/src/features/play/index.ts` — экспортировать `makeCheckRankOrder`.
- `apps/api/src/features/library/presentation/libraryPlayRoutes.ts` — добавить `checkRankOrder` и маршрут `POST /:number/rank-order/check` под `deps.limiters.check`.
- `apps/api/src/features/ai/application/buildActivityPrompt.ts` — добавить `RANK_ORDER_SYSTEM_PROMPT` и ветку `case RANK_ORDER_ACTIVITY`.
- `apps/api/src/features/ai/application/parseActivityOutput.ts` — добавить `parseRankOrderOutput` и ветку `RANK_ORDER_ACTIVITY`.

### `apps/api` (создать)
- `apps/api/prisma/migrations/<timestamp>_add_rank_order/migration.sql` — **[ВЫСОКИЙ РИСК]** обновление CHECK `quizzes_type_check` + новый CHECK `quizzes_rankorder_questions_check`.
- `apps/api/src/features/rankOrder/types.ts`
- `apps/api/src/features/rankOrder/application/rankOrderErrors.ts`
- `apps/api/src/features/rankOrder/application/rankOrderImages.ts`
- `apps/api/src/features/rankOrder/application/createRankOrder.ts`
- `apps/api/src/features/rankOrder/application/getRankOrder.ts`
- `apps/api/src/features/rankOrder/application/updateRankOrder.ts`
- `apps/api/src/features/rankOrder/application/deleteRankOrder.ts`
- `apps/api/src/features/rankOrder/infrastructure/rankOrderRepository.ts`
- `apps/api/src/features/rankOrder/presentation/rankOrderRoutes.ts`
- `apps/api/src/features/rankOrder/index.ts`
- `apps/api/src/features/play/application/checkRankOrder.ts`

---

### `apps/web` (изменить)
- `apps/web/src/entities/activity/activityTypes.ts` — добавить `rankorder` в `ACTIVITY_TYPES` и `ACTIVITY_COUNT_KEYS` (`cards`).
- `apps/web/src/entities/activity/GameTypePreview.vue` — добавить SVG-схему для `rankorder`.
- `apps/web/src/entities/activity/ActivityThumbnail.vue` — добавить ветку `thumbnail.type === 'rankorder'`.
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — скрывать блоки «Показывать ответы» и «Оценивание» для `flippairs` и `rankorder`.
- `apps/web/src/features/ai-activity-form/AiActivityForm.vue` — скрывать `showAnswers` и `grading` для `flippairs` и `rankorder`.
- `apps/web/src/widgets/my-activities/useMyActivities.ts` — добавить `rankorder: rankOrderApi` в `REMOVE_APIS`.
- `apps/web/src/pages/PlayPage.vue` — добавить `rankorder`, скрыть `:rules-note` для `flippairs` и `rankorder`.
- `apps/web/src/pages/TeacherAiPage.vue` — добавить ветку `RANK_ORDER_ACTIVITY`.
- `apps/web/src/shared/i18n/locales/ru.ts`, `en.ts`, `de.ts`, `fr.ts`.

### `apps/web` (создать)
- `apps/web/app/pages/teacher/rank-order/new.vue`, `[id].vue`
- `apps/web/src/pages/RankOrderEditorPage.vue`
- `apps/web/src/entities/rank-order/` (`types.ts`, `newRankOrder.ts`, `rankOrderApi.ts`, `rankOrderPlayApi.ts`, `index.ts`)
- `apps/web/src/widgets/rank-order-editor/` (`store.ts`, `rankOrderErrors.ts`, `RankOrderEditor.vue`, `index.ts`)
- `apps/web/src/widgets/rank-order-play/` (`store.ts`, `useRankOrderPlayTimer.ts`, `components/RankOrderBoard.vue`, `components/RankOrderResult.vue`, `RankOrderPlay.vue`, `index.ts`)

---

## Шаги реализации

### 1. Общие схемы и роуты (`packages/shared`) [medium]
- `rankOrderContentSchema`: `{ prompt, startLabel, endLabel, items }`, где `items` (3–10) = `{ text, imageId }`.
- Запрет дублей `text` по `rankOrderKey` и дублей не-null `imageId`.
- `showAnswers: false`, `gradingScale: null`.
- `playRankOrderResponseSchema`: `{ type: 'rankorder', title, version, timer, introTheme, prompt, startLabel, endLabel, items: [{ text, imageUrl }] }`.
- `playRankOrderCheckInputSchema`: `{ version, order: string[] }` → `{ correctPositions: boolean[], allCorrect: boolean }`.

### 2. Миграция PostgreSQL / Prisma (`apps/api/prisma`) [small — ВЫСОКИЙ РИСК]
- Обновить `quizzes_type_check`, добавить `quizzes_rankorder_questions_check` (`items` длиной 3..10, `grading_scale IS NULL`, `show_answers = false`).

### 3. Фича кабинета `apps/api/src/features/rankOrder` + `QuizImage` [medium]
- По паттерну `features/flipPairs/`: привязка `QuizImage` в транзакции, отвязка и очистка файлов после коммита.

### 4. Игра (`features/play`), библиотека (`features/library`, `quizzes`) и AI [medium]
- `toPlayRankOrderResponse` с гарантией, что перемешанный порядок ≠ правильному.
- `checkRankOrder`: валидация версии (409) и перестановки (400), возврат `correctPositions` и `allCorrect`.
- `toActivityThumbnail`: только `prompt`, `startLabel`, `endLabel`, `itemCount` — без карточек (нулевая утечка порядка).
- `takeLibraryQuiz`: копирование картинок под новыми UUID через `copyImages`.
- AI: промпт + парсер `{ title, prompt, startLabel, endLabel, items }`.

### 5. Фронтенд: сущность, каталог, настройки, AI и локали (`apps/web`) [medium]
- Локали: RU «Расставь по порядку», EN «Put in order», DE «In Reihenfolge», FR «Remettre dans l’ordre».

### 6. Фронтенд: редактор (`widgets/rank-order-editor`) [medium]
- Mobile-first 375px: `prompt`, `startLabel`, `endLabel`, нумерованный список карточек с текстом, `ImageField variant="card"` и кнопками `↑`/`↓`.

### 7. Фронтенд: страница задания (`widgets/rank-order-play`) [large]
- Mobile-first 375px: `startLabel` сверху, карточки (`[ручка DnD] [миниатюра 48×48] [текст] [↑/↓]`), `endLabel` снизу, кнопка «Проверить».
- После проверки: зелёные с `✓` / красные с `✕`, можно переставлять и проверять снова до 100%, затем экран победы (`RankOrderResult.vue`).

---

## Безопасность и риски
1. **Prisma-миграция (ВЫСОКИЙ РИСК):** необратима.
2. **Защита `imageId`:** `attach` проверяет владельца `teacherId` и непривязанность; чужой `imageId` откатывает транзакцию с `400`.
3. **Утечка порядка:** `GET /api/play/:token` отдаёт только перемешанные `{ text, imageUrl }`, миниатюра библиотеки карточек не содержит.
4. **Новые зависимости:** 0.

---

## Утверждённые решения
1. **Миниатюра в библиотеке:** без карточек (`prompt` + `startLabel`/`endLabel` + счётчик `itemCount`), нулевая утечка порядка.
2. **Уникальность текста карточек:** тексты уникальны (без учёта регистра/пробелов), проверка по `order: string[]`.
3. **Картинка на 375px:** компактная миниатюра `48×48px` в строке карточки, без увеличения по тапу в v1.
4. **AI-догенерация при непустом списке:** заменять список целиком.
