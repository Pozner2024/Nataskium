# Plan: Combo Activity (`combo`) & Custom Grading Scale

## Goal
Реализовать новый тип задания **Комбинированное задание (`combo`)**, позволяющий учителю комбинировать в одном задании блоки любых из 11 существующих типов в произвольном порядке, настраивать стандартную или собственную шкалу оценивания (`custom_grading_scale`), а также генерировать микс выбранных типов с помощью ИИ — при максимальном переиспользовании схем, логики проверки и UI-компонентов.

---

## Ключевые архитектурные решения

### 1. Ключ и маршруты
- Ключ в `ACTIVITY_KINDS`: `'combo'` (`COMBO_ACTIVITY = 'combo'`).
- Slug в `GAME_TYPE_SLUGS`: `'combo'` (`/games/combo`).
- Кабинет учителя: `/teacher/combo/new`, `/teacher/combo/:id`.
- API кабинета: `/api/combo` (`POST /`, `GET|PATCH|DELETE /:id`).
- API игры: `/api/play/:shareToken/combo/check`, `/api/play/:shareToken/combo/finish` (и зеркальные пути в `/api/library/play/:number/combo/*`).

### 2. Модель данных блока (`ComboBlock`)
- В `quizzes.questions` (JSONB) хранится плоский массив `ComboBlock[]` длиной `2..20` (`MIN_COMBO_BLOCKS = 2`, `MAX_COMBO_BLOCKS = 20`).
- `COMBO_BLOCK_KINDS` = 11 базовых `ActivityKind` (без `'combo'` — рекурсия исключена на уровне типов и Zod).
- Гранулярность:
  - **Простые пошаговые типы (1 блок = 1 элемент):**
    - `{ kind: 'quiz', question: QuizQuestion }`
    - `{ kind: 'truefalse', item: TrueFalseItem }`
    - `{ kind: 'shortanswer', question: ShortAnswerQuestion }`
    - `{ kind: 'anagram', item: AnagramItem }`
  - **Составные оцениваемые типы (1 блок = 1 экран):**
    - `{ kind: 'matching', pairs: MatchingPair[] }`
    - `{ kind: 'fillblanks', content: FillBlanksContent }`
    - `{ kind: 'groupsort', groups: GroupSortGroup[] }`
    - `{ kind: 'crossword', content: CrosswordContent }`
    - `{ kind: 'wordsearch', content: WordSearchContent }`
  - **Безоценочные игровые типы (1 блок = 1 экран):**
    - `{ kind: 'flippairs', cards: FlipPairsCard[] }`
    - `{ kind: 'rankorder', content: RankOrderContent }`
- Все внутренние схемы переиспользуются напрямую из `packages/shared/schemas/*` без дублирования правил валидации.

### 3. Хранение собственной шкалы оценок (`custom_grading_scale`)
**Выбор: отдельная колонка `custom_grading_scale JSONB` в таблице `quizzes` + значение `'custom'` в `grading_scale`.**

Сравнение вариантов:
| Критерий | Отдельная колонка `custom_grading_scale` (выбран) | Внутри `quizzes.questions` jsonb |
|---|---|---|
| Переиспользование в других 10 типах | Работает сразу без миграций и переделки `questions` (`AGENTS.md`) | Привязано только к `combo` |
| SQL `graded` в библиотеке и списках | `grading_scale IS NOT NULL` работает без изменений | Пришлось бы парсить `questions` |
| SQL CHECK-инварианты | Простой и строгий CHECK на `2..12` ступеней | Сложный условный CHECK по типу |
| Эволюция в шаблоны шкал учителя | Легко копировать пресет в `custom_grading_scale` | Нужно переносить структуру |

Инварианты `customGradingScaleSchema` (`packages/shared/grading`):
- Массив `{ minPercent: number, label: string }`, длина `2..12` (`MIN_CUSTOM_SCALE_STEPS = 2`, `MAX_CUSTOM_SCALE_STEPS = 12`).
- `minPercent`: целое `0..100`, все значения уникальны, **обязательно содержит `minPercent === 0`**.
- `label`: непустая строка до 20 символов (`CUSTOM_SCALE_LABEL_MAX_LENGTH = 20`), без небезопасных символов (`hasNoUnsafeChars`).
- Нормализация: сортировка по убыванию `minPercent`.
- По умолчанию у нового `combo`: `gradingScale = null`, `customGradingScale = null` (оценка выключена).

### 4. Расчёт итогового процента и оценки
- Безоценочные блоки (`flippairs`, `rankorder`) **не участвуют** в расчёте процента.
- Если в `combo` нет ни одного оцениваемого блока:
  - `comboInputSchema` требует `gradingScale === null` (и `customGradingScale === null`).
  - В `ActivitySettings` переключатель оценки отключён с подсказкой.
  - `POST /combo/finish` возвращает `result: null`.
- Если оцениваемые блоки есть (рекомендуемый вариант — **по элементам**):
  - Каждый оцениваемый блок возвращает массив элементарных баллов `number[]` (`0..QUESTION_POINTS`, где `QUESTION_POINTS = 60`):
    - `quiz`: 1 элемент (`0..60`, с частичным зачётом через `scoreQuestion`)
    - `truefalse`, `shortanswer`, `anagram`: 1 элемент (`0` или `60`)
    - `matching`: по 1 элементу на пару (`0` или `60`)
    - `fillblanks`: по 1 элементу на пропуск (`0` или `60`)
    - `groupsort`: по 1 элементу на карточку (`0` или `60`)
    - `crossword`, `wordsearch`: по 1 элементу на слово (`0` или `60`)
  - Все массивы конкатенируются в общий `points[]` и передаются в `summarizeQuiz(points, gradingScale, customGradingScale)`.
  - Целочисленная арифметика (`calculatePercent`) сохраняется без потерь точности float.

### 5. AI-генерация для `combo`
- В `aiGenerateInputSchema` добавляется ветка `kind: 'combo'`:
  - `kinds: z.array(comboBlockKindSchema).min(2).max(6)` (уникальные типы, выбранные учителем).
  - `count: z.number().int().min(2).max(12)` (общее число блоков).
- Ограничения стабильности JSON:
  - Все 11 типов доступны, но для `crossword` и `wordsearch` ИИ возвращает **только черновики слов** (`crosswordDraftItemsSchema` / `wordSearchDraftWordsSchema`), а сетки строит наш детерминированный генератор.
  - В промпте и валидаторе: не более **1** `crossword` и не более **1** `wordsearch` на один AI-запрос; компактные размеры составных блоков (3–5 пар/пропусков/слов), чтобы укладываться в лимит токенов (`maxTokens` до `8192`).
  - `flippairs` генерируется только текстовыми карточками (`imageId: null`).

---

## Files to Modify

### Database & Prisma
- `apps/api/prisma/schema.prisma` — добавить `customGradingScale Json? @map("custom_grading_scale")` в `Quiz`, обновить комментарии `type` и `questions`.

### Shared (`packages/shared`)
- `packages/shared/grading/scales.ts` — добавить `CUSTOM_GRADING_SCALE = 'custom'`, `GradingScaleValue`, константы кастомной шкалы.
- `packages/shared/grading/scoring.ts` — расширить `summarizeQuiz(points, scale, customThresholds?)` с сохранением обратной совместимости.
- `packages/shared/grading/index.ts` — экспорт новых типов/функций.
- `packages/shared/schemas/activity.ts` — добавить `'combo'` в `ACTIVITY_KINDS`, `COMBO_ACTIVITY`, `COMBO_BLOCK_KINDS`, `comboBlockKindSchema`.
- `packages/shared/schemas/playActivity.ts` — добавить `playComboResponseSchema` в `playActivityResponseSchema`.
- `packages/shared/schemas/library.ts` — добавить ветку `'combo'` в `libraryThumbnailSchema`.
- `packages/shared/schemas/ai.ts` — добавить ветку `combo` в `AI_ITEM_COUNT_BOUNDS`, `aiGenerateInputSchema`, `aiGenerateResponseSchema`.
- `packages/shared/schemas/index.ts` — экспорты схем `combo` и `customGradingScale`.
- `packages/shared/routes/gamePages.ts` — добавить `combo: 'combo'` в `GAME_TYPE_SLUGS`.
- `packages/shared/routes/teacherPages.ts` — добавить `combo: { new, edit }` в `TEACHER_PAGE_PATHS`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`.

### Backend (`apps/api`)
- `apps/api/src/app.ts` — `MAX_COMBO_BODY_SIZE_BYTES = 320 * 1024` в `bodyLimitFor`, подключить `combo` (репозиторий, транзакция с картинками, роутер), `checkCombo`/`finishCombo` в `play` и `libraryPlay`, `createCombo` в `takeLibraryQuiz`.
- `apps/api/src/features/quizzes/infrastructure/quizRepository.ts` — ветка `COMBO_ACTIVITY` в `listByTeacher` (`questionCount`, `head`).
- `apps/api/src/features/library/infrastructure/libraryRepository.ts` — ветка `COMBO_ACTIVITY` в `list`, добавить `customGradingScale: true` в `COPY_SELECT`.
- `apps/api/src/features/library/application/takeLibraryQuiz.ts` — ветка `takeCombo` с копированием картинок из 4 типов блоков и копированием `customGradingScale`.
- `apps/api/src/features/library/presentation/libraryPlayRoutes.ts` — подключить `/combo/check` и `/combo/finish`.
- `apps/api/src/shared/application/activityThumbnail.ts` — ветка `'combo'` (без утечки ответов).
- `apps/api/src/features/play/application/getPlayActivity.ts` — подключить `combo` и переиспользовать `blockProjectors`.
- `apps/api/src/features/play/presentation/playRoutes.ts` — маршруты `POST /:shareToken/combo/check` и `POST /:shareToken/combo/finish`.
- `apps/api/src/features/play/index.ts` — экспорт новых use-cases.
- `apps/api/src/features/ai/application/buildActivityPrompt.ts` — ветка `COMBO_ACTIVITY`.
- `apps/api/src/features/ai/application/parseActivityOutput.ts` — ветка `COMBO_ACTIVITY`.
- `apps/api/src/features/ai/application/generateActivity.ts` — расчёт `maxTokens` для `combo`.

### Frontend (`apps/web`)
- `apps/web/src/features/activity-settings/types.ts` — добавить `customGradingScale?: GradeThreshold[] | null`.
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — поддержка выбора `'custom'` и `CustomScaleEditor.vue` (и дизейбл оценки при 0 оцениваемых блоков).
- `apps/web/src/entities/activity/GameTypePreview.vue`, `ActivityThumbnail.vue`, `ActivityTypeIcon.vue`, `activityTypes.ts` — визуализация `combo`.
- `apps/web/src/pages/PlayPage.vue` — ветка `combo` (`ComboPlay`, интро, правила, `rulesNote`).
- `apps/web/src/features/take-library-quiz/` — ветка `combo` в `takenEditPath`.
- `apps/web/src/features/ai-activity-form/AiActivityForm.vue` — чипы мультивыбора типов блоков при `activityKind === 'combo'`.
- `apps/web/src/pages/TeacherAiPage.vue` — обработка `result.kind === COMBO_ACTIVITY` → `comboEditorStore.applyGeneratedDraft(...)`.
- `apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts` — переводы для `combo` и `customScale`.

---

## Files to Create

### Database
- `apps/api/prisma/migrations/<timestamp>_add_combo_and_custom_grading_scale/migration.sql` — миграция (**HIGH RISK**).

### Shared (`packages/shared`)
- `packages/shared/schemas/customGradingScale.ts` — Zod-схема и валидатор кастомной шкалы.
- `packages/shared/schemas/combo.ts` — `comboBlockSchema`, `comboInputSchema`, `comboResponseSchema`, `playComboResponseSchema`, `playComboCheckInputSchema`, `playComboCheckResponseSchema`, `playComboFinishInputSchema`, `playComboFinishResponseSchema`.

### Backend (`apps/api`)
- `apps/api/src/features/combo/`:
  - `types.ts`, `index.ts`
  - `application/comboErrors.ts`, `comboImages.ts`, `getCombo.ts`, `createCombo.ts`, `updateCombo.ts`, `deleteCombo.ts`
  - `infrastructure/comboRepository.ts`
  - `presentation/comboRoutes.ts`
- `apps/api/src/features/play/application/`:
  - `blockEvaluators.ts` — чистые функции проверки каждого из 11 типов (переиспользуются одиночными use-cases и `combo`).
  - `blockProjectors.ts` — чистые функции проекции блока в публичный формат без ответов.
  - `checkCombo.ts` — use-case проверки отдельного блока.
  - `finishCombo.ts` — use-case финальной проверки всех блоков и расчёта оценки.
- `apps/api/src/features/ai/application/`:
  - `buildComboPrompt.ts` — системный и пользовательский промпт для микса типов.
  - `parseComboOutput.ts` — парсинг и нормализация ответа ИИ для `combo`.

### Frontend (`apps/web`)
- `apps/web/src/entities/combo/`: `comboApi.ts`, `comboPlayApi.ts`, `types.ts`, `index.ts`.
- `apps/web/src/features/activity-settings/components/CustomScaleEditor.vue` — редактор ступеней своей шкалы (mobile-first).
- `apps/web/src/features/activity-block-editors/`: переиспользуемые формы редактирования одного блока по `kind` (без зависимости от Pinia-сторов виджетов) + `index.ts`.
- `apps/web/src/features/activity-block-players/`: переиспользуемые игровые экраны одного блока по `kind` (без зависимости от Pinia-сторов виджетов) + `index.ts`.
- `apps/web/src/widgets/combo-editor/`: `ComboEditor.vue`, `store.ts` (нужен для черновика из AI и общего состояния блоков/шкалы), `registry.ts`, `components/BlockPickerSheet.vue`, `components/ComboBlockCard.vue`, `index.ts`.
- `apps/web/src/widgets/combo-play/`: `ComboPlay.vue`, `store.ts` (нужен для прогресса, ответов, таймера, результата), `registry.ts`, `components/ComboResult.vue`, `index.ts`.
- `apps/web/src/pages/ComboEditorPage.vue`
- `apps/web/app/pages/teacher/combo/new.vue` — тонкий Nuxt-роут.
- `apps/web/app/pages/teacher/combo/[id].vue` — тонкий Nuxt-роут.

---

## Steps (Поэтапные фазы)

### Фаза 1. Фундамент: БД + `packages/shared` [medium]
1. **Миграция Prisma (HIGH RISK):**
   - Добавить `custom_grading_scale JSONB` в `quizzes`.
   - Обновить `quizzes_type_check` (добавить `'combo'`).
   - Обновить `quizzes_grading_scale_check` (добавить `'custom'`).
   - Добавить `quizzes_custom_grading_scale_check` (связка `grading_scale = 'custom'` ↔ массив из `2..12` элементов, иначе `NULL`).
   - Добавить `quizzes_combo_blocks_check` (`type <> 'combo' OR (jsonb_typeof(questions) = 'array' AND jsonb_array_length(questions) BETWEEN 2 AND 20)`).
2. **`packages/shared/grading`:**
   - Добавить `CUSTOM_GRADING_SCALE`, `resolveGradingThresholds`, обновить `summarizeQuiz`.
3. **`packages/shared/schemas` & `routes`:**
   - Создать `customGradingScale.ts` и `combo.ts` (все публичные play-схемы — строго `z.strictObject`).
   - Обновить `activity.ts`, `playActivity.ts`, `library.ts`, `gamePages.ts`, `teacherPages.ts`.
- **Проверка фазы:** `npm run typecheck`, unit-тесты `packages/shared` (включая проверку `AssertEqual` по `ActivityKind`).

### Фаза 2. Бэкенд: CRUD `/api/combo`, картинки, списки и «Взять себе» [medium]
1. Создать `apps/api/src/features/combo/` по 3-слойному паттерну `shortAnswer/` (по одному файлу на use-case в `application/`, `makeComboRepository`, `makeComboRouter`).
2. Реализовать `comboImages.ts`: сбор и привязка `imageId` из блоков `quiz`, `shortanswer`, `flippairs`, `rankorder`; удаление отвязанных файлов после коммита транзакции.
3. В `apps/api/src/app.ts` добавить `MAX_COMBO_BODY_SIZE_BYTES = 320 * 1024` в `bodyLimitFor` только для `/api/combo*`, смонтировать роутер под общими `teacherActivityLimiters`.
4. Обновить `quizRepository.ts` (`listByTeacher`), `libraryRepository.ts` (`list`, `COPY_SELECT`), `activityThumbnail.ts` (ветка `'combo'` без ответов) и `takeLibraryQuiz.ts` (ветка `takeCombo` с копированием картинок и `customGradingScale`).
- **Проверка фазы:** unit и интеграционные тесты CRUD `/api/combo`, лимита 100 заданий, привязки/удаления картинок, копирования из библиотеки.

### Фаза 3. Бэкенд: общие оценщики и проигрывание `/api/play/:token/combo/*` [large]
1. Вынести чистые функции проверки (`blockEvaluators.ts`) и проекции без ответов (`blockProjectors.ts`) в `apps/api/src/features/play/application/`. Подключить их в существующие одиночные `finish*.ts` / `check*.ts` / `getPlayActivity.ts` без изменения внешнего контракта.
2. Реализовать `checkCombo.ts` (`showAnswers: false` → 404 для оцениваемых блоков; для `rankorder` доступен всегда) и `finishCombo.ts` (подсчёт `points[]` по всем оцениваемым блокам, `summarizeQuiz` с учётом `customGradingScale`, `result: null` если нет оцениваемых блоков, `review` только при `showAnswers: true`).
3. Подключить маршруты `/combo/check` и `/combo/finish` в `playRoutes.ts` и `libraryPlayRoutes.ts`.
- **Проверка фазы:** все существующие тесты 11 типов остаются зелёными + новые тесты `combo` (смешанные блоки, кастомная шкала, отсутствие утечек ответов, 409 при смене `version`).

### Фаза 4. Фронтенд: своя шкала + Редактор `combo` [large]
1. Реализовать `CustomScaleEditor.vue` в `features/activity-settings/` (mobile-first, 375px, доступные подписи и ошибки, фиксация порога `0%`) и поддержать его в `ActivitySettings.vue`.
2. Вынести переиспользуемые формы редактирования блоков в `features/activity-block-editors/` (чтобы не нарушать FSD `widgets` → `widgets`):
   - **Подэтап 4a:** 4 простых типа (`quiz`, `truefalse`, `shortanswer`, `anagram`) + базовый `widgets/combo-editor` (store, добавление/удаление/перестановка блоков, сохранение, картинки).
   - **Подэтап 4b:** 7 составных типов (`matching`, `fillblanks`, `groupsort`, `flippairs`, `crossword`, `wordsearch`, `rankorder`), включая генерацию сеток кроссворда/поиска слов.
3. Обновить `GameTypePreview.vue`, `ActivityThumbnail.vue`, `ActivityTypeIcon.vue`, `activityTypes.ts`, `takenEditPath`, создать `ComboEditorPage.vue` и тонкие файлы в `app/pages/teacher/combo/`.
4. Добавить переводы во все 4 локали (`ru`, `en`, `de`, `fr`) и перезапустить `nataskium-web-1`.
- **Проверка фазы:** `lint`, `typecheck`, визуальная проверка на 375px, создание и редактирование `combo` со своей шкалой и картинками.

### Фаза 5. Фронтенд: Проигрыватель `combo` [large]
1. Вынести переиспользуемые игровые экраны блоков в `features/activity-block-players/` (без зависимости от сторов одиночных виджетов):
   - **Подэтап 5a:** 4 простых типа + `widgets/combo-play` (`ComboPlay.vue`, `store.ts`, `registry.ts`, единый таймер `PlayTimer`, `EntranceCard`, `ComboResult.vue` с разбором по блокам).
   - **Подэтап 5b:** 7 составных типов (для `flippairs` — клиентское завершение этапа по открытию всех пар; для `rankorder` — кнопка проверки через `/combo/check` и переход далее; для `matching`/`fillblanks`/`groupsort` — локальный сбор ответа и отправка в финале).
2. Подключить `ComboPlay` в `PlayPage.vue` (интро, правила, `rulesNote`: скрывать про оценку, если оцениваемых блоков нет).
- **Проверка фазы:** прохождение `combo` по `/play/:token` и из библиотеки `/library/quiz/...`, проверка таймера, `showAnswers: true/false`, кастомной шкалы.

### Фаза 6. AI-генерация для `combo` [medium]
1. Расширить `packages/shared/schemas/ai.ts` (`combo` в `aiGenerateInputSchema` и `aiGenerateResponseSchema`).
2. Реализовать `buildComboPrompt.ts` и `parseComboOutput.ts` в `apps/api/src/features/ai/application/`, увеличить потолок `maxTokens` для `combo` в `generateActivity.ts`.
3. В `AiActivityForm.vue` добавить блок чипов-чекбоксов выбора типов блоков (при `activityKind === 'combo'`, валидация минимума 2 типов).
4. В `TeacherAiPage.vue` обработать `result.kind === COMBO_ACTIVITY`: передать черновик в `comboEditorStore.applyGeneratedDraft(...)` (со сборкой сеток для `crossword`/`wordsearch`) и перейти на `/teacher/combo/new`.
- **Проверка фазы:** unit-тесты `parseComboOutput` и `generateActivity`, ручная генерация микса через `/teacher/ai`.

---

## Risks & Edge Cases
- **Prisma-миграция (HIGH RISK):** изменение `CHECK`-ограничений на `quizzes` необратимо без отдельной миграции. Обязательно проверить на интеграционной БД (`db-test`), что все существующие строки проходят новые CHECK.
- **Размер запроса (413):** 20 составных блоков с кириллицей и сетками могут превысить 160 КБ — точечный лимит `MAX_COMBO_BODY_SIZE_BYTES = 320 * 1024` только для `/api/combo*`.
- **Утечка правильных ответов:** все схемы `playComboResponseSchema` и `libraryThumbnailSchema` обязаны быть `z.strictObject`; `review` не возвращается при `showAnswers: false`; `checkCombo` возвращает 404 при `showAnswers: false` (кроме безоценочного `rankorder`).
- **Картинки при редактировании и копировании:** в `combo` картинки могут быть сразу в 4 типах блоков — любое упущение в `collectComboImageIds` или `remapComboImages` приведёт к битым ссылкам или утечке чужих картинок. Нужны отдельные тесты на каждый из 4 типов внутри `combo`.
- **Обновление `packages/shared`:** затрагивает `apps/api` и `apps/web` одновременно — проверить все `switch` с `assertNever` по `ActivityKind` (список контролируется TypeScript).
- **Rate limiting и AI:** сложный `combo`-запрос потребляет больше токенов; ретрай при невалидном JSON (2 попытки с `0.7` и `0.2`) уже встроен в `generateActivity.ts`.
- **Новые зависимости:** **не требуются** — всё реализуется на существующем стеке (Zod, Prisma, Hono, Nuxt/Pinia).
- **Персональные данные:** результаты учеников по-прежнему **не сохраняются**, имя ученика не спрашивается.
- **Нат-анимации:** `apps/web/src/shared/nat/` не затрагиваются.

---

## Open Questions
1. **Вес блоков в оценке:** считаем итоговый процент **по элементам** (рекомендовано: каждая пара `matching` / пропуск `fillblanks` / слово `crossword` = 1 единица в `summarizeQuiz`) или **по блокам с равным весом** (1 вопрос `truefalse` = 1 целый `crossword`)?
2. **Видимость кастомной шкалы в UI:** включать выбор «Своя шкала» в `ActivitySettings` **сразу для всех** оцениваемых типов заданий или сначала **только для `combo`** (при общей колонке в БД)?
3. **Гранулярность простых типов:** подтверждаем, что для `quiz`, `truefalse`, `shortanswer`, `anagram` один блок = **один** вопрос/утверждение/слово?
4. **Ограничение тяжёлых блоков в редакторе:** вводить ли явный лимит на число `crossword`/`wordsearch` в одном `combo` (например, до 3), или достаточно `MAX_COMBO_BLOCKS = 20` и 320 КБ?
5. **Навигация в `ComboPlay`:** строго последовательное прохождение с оглядкой назад (как `QuizPlay`/`ShortAnswerPlay`) или свободное переключение между любыми блоками?
