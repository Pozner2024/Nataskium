# План реализации типа задания «Открой пары» (`flippairs`)

## Цель
Добавить новый тип обучающего задания «Открой пары» (`flippairs`) — классическое мемори с одинаковыми карточками в паре, поддержкой текста и/или картинок через `QuizImage`, без оценивания — через все слои Nataskium (`@nataskium/shared`, PostgreSQL/Prisma, Hono API, Nuxt/FSD фронтенд, 4 локали `ru`, `en`, `de`, `fr`).

---

## Конвенция именования

| Слой / место | Значение |
| --- | --- |
| `ACTIVITY_KINDS` и колонка `quizzes.type` | `'flippairs'` (`FLIP_PAIRS_ACTIVITY`) |
| Названия (RU / EN / DE / FR) | «Открой пары» / «Flip pairs» / «Paare aufdecken» / «Cartes à retourner» |
| URL-slug (`GAME_TYPE_SLUGS`, страницы) | `flippairs` (`/games/flippairs`, `/teacher/flippairs/new`, `/teacher/flippairs/[id]`) |
| API кабинета | `/api/flip-pairs` (`FLIP_PAIRS_ROUTES_BASE_PATH`) |
| API игры | Только `GET /api/play/:shareToken` и `GET /api/library/play/:number` (без `/check` и `/finish`) |
| Фича бэкенда | `apps/api/src/features/flipPairs/` |
| Слайсы фронтенда | `entities/flip-pairs`, `features/image-field` (вынос из `quiz-editor`), `widgets/flip-pairs-editor`, `widgets/flip-pairs-play`, `pages/FlipPairsEditorPage.vue` |

---

## Архитектурные решения и безопасность

1. **Данные в `quizzes.questions` (JSONB):** массив из **2–12** карточек `Array<{ text: string; imageId: string | null }>`.
   - `text`: до `FLIP_PAIRS_CARD_TEXT_MAX_LENGTH = 60` символов (`safeText`, без управляющих/bidi-символов).
   - Минимум одно из `text !== ''` или `imageId !== null` обязательно.
   - Все ненулевые `imageId` уникальны внутри задания (инвариант `QuizImage`: 1 картинка = 1 слот). Карточки без картинок (`imageId === null`) имеют уникальный нормализованный текст (`flipPairsKey`).
2. **Без оценивания:**
   - `gradingScale` всегда `null` (фиксируется в `flipPairsInputSchema` как `z.literal(null).default(null)` и в БД через CHECK `quizzes_flippairs_no_grade_check`).
   - `showAnswers` не настраивается в редакторе и фиксируется как `false` (`z.literal(false).default(false)`).
3. **Проверка совпадений на клиенте:**
   - `GET /api/play/:shareToken` (и `/api/library/play/:number`) удваивает карточки учителя (4–24 шт.), назначает каждой паре `pairId: 0..N-1`, подставляет публичные `imageUrl` (без `imageId`) и перемешивает колоду сервером через `secureShuffle`.
   - Клиент проверяет совпадение мгновенно (`cardA.pairId === cardB.pairId`), без сетевых запросов. «Сыграть ещё раз» перемешивает уже загруженную колоду локально.
   - **Безопасность:** оценки нет, знания не проверяются, обе карточки пары идентичны, данные учеников не сохраняются.
4. **Жизненный цикл `QuizImage`:**
   - Загрузка — через существующий `POST /api/quiz-images`.
   - `create` / `update` / `delete` в `features/flipPairs/` работают в `$transaction` с `makeQuizImageRepository(tx)` (`attach` + `detachMissing`), после коммита вызывают `discardImages` — аналогично `features/quizzes/`.
   - `takeLibraryQuiz` копирует S3-файлы с новыми UUID (`imageCopier`), чтобы удаление аккаунта автора не ломало копию.
   - `deleteAccount` и суточная очистка `createImageCleanup` уже работают по таблице `quiz_images` для всех типов заданий.
5. **ADR:** рекомендуется зафиксировать решение в `docs/adr/0021-flip-pairs-activity.md` (первый тип задания без оценки и с клиентской проверкой совпадений).

---

## Файлы для изменения

### Shared (`packages/shared`)
- `packages/shared/schemas/activity.ts` — добавить `'flippairs'` и `FLIP_PAIRS_ACTIVITY`.
- `packages/shared/schemas/playActivity.ts` — добавить `playFlipPairsResponseSchema` в `playActivityResponseSchema`.
- `packages/shared/schemas/library.ts` — добавить ветку `flippairs` в `libraryThumbnailSchema` (`cards: [{ text, imageUrl }]` до 2 карточек + `pairCount`).
- `packages/shared/schemas/ai.ts` — добавить `flippairs` в `AI_ITEM_COUNT_BOUNDS` (`min: 2, max: 12`), `aiGenerateInputSchema`, `aiGenerateResponseSchema` (если включаем AI).
- `packages/shared/schemas/index.ts` — реэкспорты из `./flipPairs`.
- `packages/shared/routes/gamePages.ts` — `flippairs: 'flippairs'` в `GAME_TYPE_SLUGS`.
- `packages/shared/routes/teacherPages.ts` — `flippairs: { new: '/teacher/flippairs/new', edit: (id) => ... }`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`.

### Backend (`apps/api`)
- `apps/api/prisma/schema.prisma` — обновить комментарии у `Quiz.type` и `Quiz.questions`.
- `apps/api/src/features/play/types.ts` и `application/getPlayActivity.ts` — добавить `PlayableFlipPairs`, `PlayFlipPairsSource`, `toPlayFlipPairsResponse`.
- `apps/api/src/features/library/types.ts` и `application/takeLibraryQuiz.ts` — добавить `LibraryCreateFlipPairsCopy`, `parseFlipPairsCopySource`, `remapFlipPairsImages`, `takeFlipPairs`.
- `apps/api/src/shared/application/activityThumbnail.ts` — ветка `FLIP_PAIRS_ACTIVITY`.
- `apps/api/src/features/ai/application/buildActivityPrompt.ts` и `parseActivityOutput.ts` — промпт и парсер для `flippairs` (если включаем AI).
- `apps/api/src/app.ts` — подключить `makeFlipPairsRepository`, `flipPairsTransaction`, `makeFlipPairsRouter`, передать `flipPairs` в `makeGetPlayActivity` и `createFlipPairs` в `makeTakeLibraryQuiz`.

### Frontend (`apps/web`)
- `apps/web/src/widgets/quiz-editor/components/QuestionCard.vue` — переключить импорт `ImageField` на `@/features/image-field`.
- `apps/web/src/entities/activity/activityTypes.ts`, `GameTypePreview.vue`, `ActivityThumbnail.vue` — добавить тип `flippairs`, иконку, SVG-превью и миниатюру (2×2: 2 открытые карточки + 2 рубашки).
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — скрывать блоки `showAnswers` и `grading`, когда `kind === 'flippairs'`.
- `apps/web/src/features/ai-activity-form/AiActivityForm.vue` — скрывать `showAnswers` и `grading` в расширенных настройках при `activityKind === 'flippairs'`, передавать `showAnswers: false, gradingScale: null`.
- `apps/web/src/widgets/my-activities/useMyActivities.ts` — добавить `flippairs: flipPairsApi` в `REMOVE_APIS`.
- `apps/web/src/pages/TeacherAiPage.vue` — ветка `FLIP_PAIRS_ACTIVITY` → `flipPairsEditorStore.applyGeneratedDraft(...)`.
- `apps/web/src/pages/PlayPage.vue` — ветка `flippairs` (`PlayView`, `intro`, `RULES_KEYS`, `loadView`, `teacherTheme`, `<FlipPairsPlay />`), скрыть `:rules-note` про оценивание для `flippairs`.
- `apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts` — переводы для каталога, редактора, игры, AI и правил.

---

## Новые файлы

- `packages/shared/schemas/flipPairs.ts` (+ `flipPairs.test.ts`)
- `apps/api/prisma/migrations/<timestamp>_add_flippairs_type/migration.sql`
- `apps/api/src/features/flipPairs/` (`types.ts`, `index.ts`, `application/{createFlipPairs,getFlipPairs,updateFlipPairs,deleteFlipPairs,flipPairsErrors,flipPairsImages}.ts`, `infrastructure/flipPairsRepository.ts`, `presentation/flipPairsRoutes.ts`)
- `apps/web/src/features/image-field/` (`ImageField.vue`, `ImageCropDialog.vue`, `imageCrop.ts`, `index.ts` — перенос из `widgets/quiz-editor/`)
- `apps/web/src/entities/flip-pairs/` (`flipPairsApi.ts`, `types.ts`, `index.ts`)
- `apps/web/src/widgets/flip-pairs-editor/` (`FlipPairsEditor.vue`, `components/FlipPairCardRow.vue`, `store.ts`, `flipPairsErrors.ts`, `index.ts`)
- `apps/web/src/pages/FlipPairsEditorPage.vue`
- `apps/web/app/pages/teacher/flippairs/new.vue` и `apps/web/app/pages/teacher/flippairs/[id].vue`
- `apps/web/src/widgets/flip-pairs-play/` (`FlipPairsPlay.vue`, `components/FlipPairsBoard.vue`, `components/FlipPairsResult.vue`, `store.ts`, `useFlipPairsPlayTimer.ts`, `index.ts`)
- `docs/adr/0021-flip-pairs-activity.md` (по согласованию)

---

## Этапы реализации

### 1. Shared-контракты и роуты [medium]
- Создать `packages/shared/schemas/flipPairs.ts` (константы `MIN_FLIP_PAIRS = 2`, `MAX_FLIP_PAIRS = 12`, `FLIP_PAIRS_CARD_TEXT_MAX_LENGTH = 60`, `flipPairsKey`, `flipPairsCardSchema`, `flipPairsCardsSchema`, `flipPairsInputSchema`, `flipPairsResponseSchema`, `playFlipPairsResponseSchema`).
- Обновить `activity.ts`, `playActivity.ts`, `library.ts`, `ai.ts`, `index.ts`, `routes/gamePages.ts`, `routes/teacherPages.ts`.
- Убедиться, что compile-time проверки `AssertEqual` в `playActivity.ts` и `library.ts` проходят.

### 2. Миграция БД [small, HIGH RISK]
- Создать миграцию `add_flippairs_type`:
  - пересоздать `quizzes_type_check` с `'flippairs'`;
  - добавить `quizzes_flippairs_questions_check` (`type <> 'flippairs' OR (jsonb_typeof(questions) = 'array' AND jsonb_array_length(questions) BETWEEN 2 AND 12)`);
  - добавить `quizzes_flippairs_no_grade_check` (`type <> 'flippairs' OR grading_scale IS NULL`).
- Обновить комментарии в `schema.prisma`.
- Проверить `quizRepository.listByTeacher` и `libraryRepository.list` (сырые SQL уже корректно считают `questionCount` и `head` для массивов).

### 3. Бэкенд: CRUD, `QuizImage`, Play, Library, Thumbnails, AI [large]
- Реализовать `apps/api/src/features/flipPairs/` по 3 слоям (`application/`, `infrastructure/`, `presentation/`) с транзакционной привязкой/отвязкой `QuizImage` и `discardImages` после коммита.
- Подключить `toPlayFlipPairsResponse` в `getPlayActivity.ts`.
- Добавить ветку `takeFlipPairs` с копированием картинок в `takeLibraryQuiz.ts`.
- Добавить ветку `FLIP_PAIRS_ACTIVITY` в `toActivityThumbnail`.
- Добавить промпт и парсер в `features/ai/` (если согласовано).
- Связать всё в `app.ts`.

### 4. Фронтенд: вынос `features/image-field` и общие точки интеграции [medium]
- Перенести `ImageField.vue`, `ImageCropDialog.vue`, `imageCrop.ts` из `widgets/quiz-editor/` в `features/image-field/` (передавать `runAuthorized` пропсом, добавить `variant: 'card'` с `CARD_IMAGE_ASPECT = 1`), обновить импорт в `QuestionCard.vue`.
- Создать `entities/flip-pairs/`.
- Обновить `entities/activity` (`activityTypes`, `GameTypePreview`, `ActivityThumbnail`), `ActivitySettings`, `AiActivityForm`, `useMyActivities`, `TeacherAiPage`, `PlayPage`.
- Добавить переводы во все 4 локали (`ru`, `en`, `de`, `fr`) и перезапустить `docker restart nataskium-web-1`.

### 5. Фронтенд: редактор учителя `widgets/flip-pairs-editor` [medium]
- Pinia `store.ts` **нужен**: хранит черновик карточек, `imageUrls` и `sourceFiles` для повторной обрезки, `handoverId` при переходе `/new` → `/[id]`, `applyGeneratedDraft` из `TeacherAiPage`, `isDirty`, ошибки валидации.
- `FlipPairsEditor.vue` + `FlipPairCardRow.vue`: название, `GroupSelect`, `AiInlineGenerator` (если включён AI), список из 2–12 карточек (поле текста + `ImageField variant="card"`), `ActivitySettings kind="flippairs"`, сохранение, плашка «Сохранено» с копированием ссылки и «Пройти задание», диалог несохранённых изменений.
- Создать `FlipPairsEditorPage.vue` и тонкие роуты `app/pages/teacher/flippairs/{new,[id]}.vue`.

### 6. Фронтенд: страница задания `widgets/flip-pairs-play` (mobile-first, 375px) [large]
- Pinia `store.ts` **нужен**: хранит колоду, открытые индексы (0–2), найденные `pairId`, блокировку кликов во время паузы при несовпадении (~800 мс), фазу (`playing` / `result` / `timeout`), паузу/возобновление таймера, локальное перемешивание при «Сыграть ещё раз».
- `FlipPairsBoard.vue`:
  - Адаптивная сетка под 375px: 2 колонки (4 карты), 3 колонки (6/12/18 карт), 4 колонки (8/10/14/16/20/22/24 карты) с касанием ≥ 44px.
  - Одинаковая рубашка в цветах активной `introTheme`; 3D-переворот с фолбэком под `prefers-reduced-motion: reduce`.
  - Лицевая сторона поддерживает: только картинку, только текст, картинку + текст.
  - Доступность: `<button>`, `aria-pressed`, `aria-label`, `aria-live="polite"`.
- `FlipPairsResult.vue`:
  - **Без** количества пар и числа ходов.
  - Только сообщение о завершении (или «Время вышло»), итоговое время (если `timer.mode !== 'none'`) и кнопка «Сыграть ещё раз».
- Подключить `useFlipPairsPlayTimer` (`PLAY_TIMER_KEY`), `usePlayerPause`, `usePlayerScrollRelease`.

### 7. Проверки (по запросу пользователя) [small]
- Unit- и интеграционные тесты (`@nataskium/shared`, `@nataskium/api`, `@nataskium/web`).
- `lint`, `typecheck`, `npm audit`, визуальная проверка на 375px, `code-reviewer`.

---

## Риски и крайние случаи

- **Миграция Prisma (high risk):** необратима; проверять на `db-test` перед dev/prod.
- **Копирование картинок из библиотеки:** при ошибке копирования на середине нужно вызывать `discardCopies`, чтобы не оставлять осиротевшие строки и файлы.
- **Истечение таймера `limit` во время анимации несовпадения:** нужно отменять `setTimeout` закрытия пары и блокировать дальнейшие клики до «Сыграть ещё раз».
- **Быстрые повторные тапы на мобильном:** блокировать клики во время ~800 мс показа несовпавшей пары, игнорировать клик по уже открытой или найденной карточке.
- **Новые зависимости:** не требуются.
