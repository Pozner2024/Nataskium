# Plan: Тип задания «Пропущенные буквы» (`missingletters`)

## Goal
Реализовать новый тип интерактивного задания **«Пропущенные буквы»** (`ActivityKind = 'missingletters'`) с двумя форматами контента (**список слов** с опциональной подсказкой и картинкой и **связный текст**), двумя способами ответа (**ввод с клавиатуры** и **выбор из 2–4 вариантов** с автоподбором и ручной правкой), интуитивным редактором кликом по буквам, серверной проверкой без утечки ответов, оцениванием по каждому пропуску, ИИ-генерацией, библиотекой и поддержкой 4 локалей (`ru`, `en`, `de`, `fr`) — без интеграции в «Комбо» в v1.

---

## Соглашения именования и ADR

Проверено по `packages/shared/schemas/activity.ts`, `packages/shared/routes/`, `apps/api/src/app.ts` и `apps/web/src/`:

| Слой / место | Имя | Аналоги в проекте |
| --- | --- | --- |
| `ACTIVITY_KINDS` / БД `quizzes.type` | `'missingletters'` | `'fillblanks'`, `'shortanswer'`, `'wordsearch'` |
| Константа в shared | `MISSING_LETTERS_ACTIVITY` | `FILL_BLANKS_ACTIVITY`, `SHORT_ANSWER_ACTIVITY` |
| Shared-модуль чистой логики | `@nataskium/shared/missing-letters` | `@nataskium/shared/short-answer`, `@nataskium/shared/crossword` |
| URL slug (`GAME_TYPE_SLUGS`), маршруты, API, ФСД-слайсы | `missing-letters` | `fill-blanks`, `short-answer`, `word-search` |
| API фича (`apps/api/src/features/`) и camelCase | `missingLetters` | `fillBlanks`, `shortAnswer`, `wordSearch` |
| Маршруты кабинета | `/teacher/missing-letters/new`, `/teacher/missing-letters/:id` | `/teacher/short-answer/...` |
| API кабинета | `/api/missing-letters` (`POST /`, `GET|PATCH|DELETE /:id`) | `/api/short-answer` |
| API игры | `/api/play/:shareToken/missing-letters/{check,finish}` и `/api/library/play/:number/missing-letters/{check,finish}` | `short-answer/{check,finish}` |

**Нужен ли новый ADR?** **Нет.** Задание полностью укладывается в принятый контракт ADR-0013 / ADR-0017 (одна таблица `quizzes`, колонка `questions` jsonb, `CHECK`-ограничение в миграции, без сохранения результатов учеников). Последние 7 типов (`fillblanks`, `groupsort`, `anagram`, `crossword`, `wordsearch`, `rankorder`, `shortanswer`, `combo`) внедрялись без отдельных ADR. Достаточно данного плана и комментариев в `schema.prisma`.

---

## Архитектура данных, безопасности и проверки

### 1. Хранение в БД (`quizzes.questions` jsonb)

Единая таблица `quizzes`, новых таблиц и колонок не требуется. В `questions` хранится дискриминированный объект `MissingLettersContent`:

```ts
// Общие поля:
// format: 'words' | 'text'
// answerMode: 'keyboard' | 'choices'

// Вариант 1: format === 'words'
{
  format: 'words',
  answerMode: 'keyboard' | 'choices',
  items: [
    {
      word: 'молоко',           // NFC-нормализованная строка, 2..40 символов, без \n (пробелы разрешены для коротких фраз вроде «в течение»)
      hint: 'Белый напиток',    // опционально, default '', до 120 символов
      imageId: string | null,   // опционально, default null (переиспользует QuizImage и ImageField)
      gaps: [
        // Индексы по Unicode code points ([...word]), строго отсортированы и не соприкасаются (prev.end < curr.start)
        // Скрывать можно только буквы (\p{L}), длина пропуска 1..4 буквы (для «нн», «тся», «ться», «tsch»)
        { start: 1, end: 2, distractors: ['а', 'е'] }, // в режиме keyboard: distractors = []
      ],
    },
  ],
}

// Вариант 2: format === 'text'
{
  format: 'text',
  answerMode: 'keyboard' | 'choices',
  text: 'В лесу растёт берёза.', // NFC, 2..2000 символов, \n разрешены (CONTROL_CHARS_EXCEPT_NEWLINE)
  gaps: [
    { start: 8, end: 9, distractors: ['о'] },
    { start: 17, end: 18, distractors: ['е', 'о'] },
  ],
}
```

**Почему `start..end` + `distractors` (а не `options` с флагом `isCorrect`):**
- Единственный источник истины для правильного ответа — срез `[...text].slice(start, end).join('')`, он не может рассинхронизироваться с вариантами.
- В режиме `choices` каждый пропуск хранит 1–3 *неверных* варианта (`distractors`), уникальных между собой и отличных от правильной подстроки (после нормализации) — итого у учащегося 2–4 варианта (например, `н` / `нн` или `тся` / `ться`).
- **Важно про `MAX_GAP_LENGTH = 4`:** ограничение в 4 буквы (а не 3) позволяет скрывать `-ться` целиком, `tsch`, `tion`, оставаясь в рамках буквосочетаний, а не целых слов.
- **Инвариант NFC:** строки приводятся к Unicode NFC (`.normalize('NFC')`) в редакторе и в Zod `.overwrite()` **до** индексации `[...str]`, чтобы символы `й`, `ё`, `é`, `ä`, вставленные в NFD (например, из буфера macOS), всегда были одной плиткой и совпадали по индексам между клиентом и сервером.
- **Инвариант видимости:** в слове должна остаться хотя бы 1 видимая буква; пробелы и знаки препинания скрывать нельзя; соседние кликнутые буквы автоматически склеиваются в один пропуск (`prev.end < curr.start`).

### 2. Лимиты (`packages/shared/schemas/missingLetters.ts`)

| Константа | Значение | Обоснование |
| --- | --- | --- |
| `MIN_MISSING_LETTERS_WORDS` / `MAX_MISSING_LETTERS_WORDS` | `2` / `20` | Как у `anagram` |
| `MISSING_LETTERS_WORD_MIN_LENGTH` / `MAX_LENGTH` | `2` / `40` | Длинные слова (нем.) и короткие орфографические фразы («в течение») |
| `MISSING_LETTERS_HINT_MAX_LENGTH` | `120` | Как у `anagram` |
| `MIN_MISSING_LETTERS_GAPS_PER_WORD` / `MAX_...` | `1` / `5` | Защита от бессмысленных карточек и перегрузки UI |
| `MIN_MISSING_LETTERS_TEXT_GAPS` / `MAX_...` | `2` / `20` | Как у `fillblanks` |
| `MAX_MISSING_LETTERS_TEXT_LENGTH` | `2000` | Комфортный абзац, легко укладывается в 100 КБ лимит тела |
| `MAX_MISSING_LETTERS_TOTAL_GAPS` | `50` | Жёсткий верхний предел для `words` (20 слов) и массива `finish.answers` |
| `MIN_MISSING_LETTERS_GAP_LENGTH` / `MAX_...` | `1` / `4` | 1–4 буквы подряд (`о`, `нн`, `тся`, `ться`) |
| `MIN_MISSING_LETTERS_DISTRACTORS` / `MAX_...` | `1` / `3` | 2–4 варианта ответа в режиме `choices` |
| `MAX_MISSING_LETTERS_OPTION_LENGTH` | `4` | Длина каждого дистрактора (1..4 буквы) |
| `MISSING_LETTERS_STUDENT_INPUT_MAX_LENGTH` | `12` | Запас на случайные пробелы при вводе с клавиатуры до `.trim()` |

### 3. Публичный ответ `/api/play/:shareToken` (БЕЗ утечки ответов)

Сервер преобразует `start..end` в массив видимых фрагментов `segments` (как у `fillblanks`) и полностью отбрасывает `word`, `text`, `gaps`, `distractors` и `imageId`. Валидируется `.strict()`-схемой.

```ts
// Общие поля:
// type: 'missingletters', title, showAnswers, shuffleQuestions (false в режиме text),
// version, timer, introTheme, answerMode: 'keyboard' | 'choices'

// format: 'words'
{
  ...,
  format: 'words',
  items: [
    {
      segments: ['м', 'л', 'ко'],   // segments.length === gapCount + 1; скрытых букв НЕТ
      hint: 'Белый напиток',
      imageUrl: 'https://...' | null,
      // Только при answerMode === 'choices'; длина === segments.length - 1
      // Каждый массив перемешан CSPRNG (secureShuffle) заново на каждый GET, БЕЗ метки правильного
      choices?: [['а', 'о', 'е'], ['о', 'а']],
    },
  ],
}

// format: 'text'
{
  ...,
  format: 'text',
  segments: ['В лесу р', 'стёт бер', 'за.'],
  choices?: [['о', 'а'], ['ё', 'е', 'о']], // только при answerMode === 'choices'
}
```

**Защита от косвенной утечки длины пропуска:** поле `gapLength` намеренно **не отдаётся** ни в `choices`, ни в `keyboard`! Иначе для пар `н`/`нн` или `тся`/`ться` длина слота выдала бы правильный вариант. Учащийся всегда видит компактный слот единого вида.

### 4. Серверная нормализация и проверка (`@nataskium/shared/missing-letters`)

```ts
export function normalizeMissingLettersAnswer(raw: string): string {
  return raw.normalize('NFC').trim().toLowerCase()
}
```

**Зафиксированные правила проверки:**
- Регистр **не влияет** (`А === а`, `É === é`, `Ä === ä`).
- Unicode приводится к **NFC** (комбинированная диакритика эквивалентна предсобранной).
- Пробелы по краям обрезаются (`.trim()`).
- **`ё` и `е` различаются строго (`ё !== е`)**, диакритика (`é !== e`, `ä !== a`) и немецкая `ß !== ss` различаются строго, **опечатки (Левенштейн) не прощаются** — т.к. суть задания именно в орфографии и точном выборе буквы.
- Намеренно используется `.toLowerCase()`, а **не** `.toUpperCase().toLowerCase()` (которое склеивало бы `ß` → `SS` → `ss`).

### 5. Контракты `check` и `finish`

- **`POST /api/play/:shareToken/missing-letters/check`** (и `/api/library/play/:number/missing-letters/check`, лимитер `check`):
  - Доступен **только** при `showAnswers === true` и `format === 'words'` (иначе **404** — маршрут не существует для скрытых ответов / формата `text`).
  - Тело: `{ version, itemIndex: number, answers: string[] }` (длина строго равна числу пропусков в слове `itemIndex`, каждая строка непустая).
  - Ответ: `{ results: boolean[], correctAnswers: string[] }`.
- **`POST /api/play/:shareToken/missing-letters/finish`** (и `/api/library/play/:number/missing-letters/finish`, лимитер `finish`):
  - Доступен для обоих форматов (`words` и `text`).
  - Тело: `{ version, answers: (string | null)[] }` — плоский массив длиной строго `totalGaps` (в `words` — все пропуски по порядку слов на сервере; в `text` — все пропуски по порядку). `null` = «не отвечено» (0 баллов).
  - Оценивание: `hits` по каждому пропуску → `summarizeQuiz(hits.map(h => h ? QUESTION_POINTS : 0), gradingScale, customGradingScale)` → единый процент `correctGaps / totalGaps` и шкала (встроенная или кастомная).
  - Ответ: `{ result: QuizResult, review?: { results: boolean[], correctAnswers: string[] } }` (`review` возвращается **только** при `showAnswers === true`).

### 6. Превью в списке кабинета и библиотеке (`thumbnail`)

- SQL в `quizRepository` и `libraryRepository` возвращает `questionCount` = **общее число пропусков** (`jsonb_array_length(questions->'gaps')` для `text`; `jsonb_array_length(jsonb_path_query_array(questions, '$.items[*].gaps[*]'))` для `words`) и компактный `head` (для `words` — первый элемент; для `text` — `{ format, text, gaps }`).
- `toActivityThumbnail` **вырезает все скрытые буквы** и возвращает в `LibraryThumbnail` только безопасный объект:
  ```ts
  {
    type: 'missingletters',
    format: 'words' | 'text',
    segments: string[], // до LIBRARY_THUMBNAIL_SEGMENTS (3..4) фрагментов, без ответов
    hint: string,       // clipped, '' для text
    imageUrl: string | null,
    gapCount: number,
  }
  ```

---

## Files to Modify

### Shared (`packages/shared`)
- `packages/shared/package.json` — добавить export `"./missing-letters": "./missing-letters/index.ts"`.
- `packages/shared/schemas/activity.ts` — добавить `'missingletters'` в `ACTIVITY_KINDS` и `MISSING_LETTERS_ACTIVITY`.
- `packages/shared/schemas/playActivity.ts` — добавить `playMissingLettersResponseSchema` в `playActivityResponseSchema`.
- `packages/shared/schemas/library.ts` — добавить ветку `missingletters` в `libraryThumbnailSchema`.
- `packages/shared/schemas/ai.ts` — добавить `missingletters` в `AI_ITEM_COUNT_BOUNDS`, `aiGenerateInputSchema` (с полями `format`, `answerMode`) и `aiGenerateResponseSchema`.
- `packages/shared/schemas/index.ts` — реэкспорт схем, констант и типов из `./missingLetters`.
- `packages/shared/routes/gamePages.ts` — добавить `missingletters: 'missing-letters'` в `GAME_TYPE_SLUGS`.
- `packages/shared/routes/teacherPages.ts` — добавить `missingletters: { new, edit }` в `TEACHER_PAGE_PATHS`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`.

### Backend (`apps/api`)
- `apps/api/prisma/schema.prisma` — обновить комментарий над `type` и `questions` в модели `Quiz`.
- `apps/api/src/app.ts` — подключить `missingLetters` repo, transaction, router, play use-cases (`getPlayActivity`, `checkMissingLetters`, `finishMissingLetters`), `takeLibraryQuiz.createMissingLetters`.
- `apps/api/src/features/quizzes/infrastructure/quizRepository.ts` — ветки `MISSING_LETTERS_ACTIVITY` в SQL `listByTeacher` и `listTrashedByTeacher`.
- `apps/api/src/features/library/infrastructure/libraryRepository.ts` — ветка `MISSING_LETTERS_ACTIVITY` в SQL `list`.
- `apps/api/src/shared/application/activityThumbnail.ts` — `case MISSING_LETTERS_ACTIVITY` (маскирование пропусков без утечки букв).
- `apps/api/src/features/play/types.ts` — добавить `PlayableMissingLetters`, `PlayMissingLettersSource`.
- `apps/api/src/features/play/application/getPlayActivity.ts` — добавить `toPlayMissingLettersResponse` и поиск по токену.
- `apps/api/src/features/play/presentation/playRoutes.ts` — добавить `POST /:shareToken/missing-letters/{check,finish}`.
- `apps/api/src/features/play/index.ts` — экспорт новых use-cases и типов.
- `apps/api/src/features/library/types.ts` — добавить `LibraryCreateMissingLettersCopy`.
- `apps/api/src/features/library/application/takeLibraryQuiz.ts` — добавить `takeMissingLetters` с `remapMissingLettersImages` (для `format === 'words'`).
- `apps/api/src/features/library/presentation/libraryPlayRoutes.ts` — добавить `POST /:number/missing-letters/{check,finish}`.
- `apps/api/src/features/ai/application/buildActivityPrompt.ts` — добавить промпты генерации для `words` и `text` (разметка `[...]` в словах).
- `apps/api/src/features/ai/application/parseActivityOutput.ts` — парсер `parseMissingLettersOutput` (разбор `[...]` в индексы `start..end`, автоподбор дистракторов для `choices`, строгая Zod-валидация).
- `apps/api/src/features/assistant/application/buildAssistantPrompt.ts` — обновить `PLATFORM_FACTS` (13 типов заданий, описание «Пропущенных букв»).

### Frontend (`apps/web`)
- `apps/web/src/entities/activity/activityTypes.ts` — иконка, цвет (`orange` или `green`) и `ACTIVITY_COUNT_KEYS` (`blanks`) для `missingletters`.
- `apps/web/src/entities/activity/GameTypePreview.vue` — SVG-схема для `missingletters` и ветка в `kind`.
- `apps/web/src/entities/activity/ActivityThumbnail.vue` — превью миниатюры с пропусками для `missingletters` и ветка в `kind`.
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — добавить `missingletters` в `HINT_KEYS` и опциональный проп `showShuffle?: boolean` (чтобы скрывать `shuffleQuestions` в формате `text` и показывать в `words`).
- `apps/web/src/features/ai-activity-form/AiActivityForm.vue` — при выборе `missingletters` показать чипы выбора формата (`words`/`text`) и способа ответа (`keyboard`/`choices`) и передавать их в `generate()`.
- `apps/web/src/features/ai-activity-form/AiInlineGenerator.vue` — поддержка `missingletters` (пропы дефолтного `format` и `answerMode` из редактора, чипы переключения).
- `apps/web/src/widgets/my-activities/useMyActivities.ts` — добавить `missingletters: missingLettersApi` в `REMOVE_APIS`.
- `apps/web/src/pages/PlayPage.vue` — ветки `missingletters` в `PlayView`, `intro`, `RULES_KEYS`, `loadView`, `teacherTheme` и `<MissingLettersPlay>`.
- `apps/web/src/pages/TeacherAiPage.vue` — подключить `useMissingLettersEditorStore` и ветку `MISSING_LETTERS_ACTIVITY`.
- `apps/web/src/shared/i18n/locales/ru.ts`, `en.ts`, `de.ts`, `fr.ts` — все ключи переводов (`gameTypes.missingletters`, `play.intro`, `play.rules`, `missingLettersPlay`, `teacher.missingLettersSettings`, `teacher.missingLettersEditor`, `aiForm.inlineToggle/inlineSubmit/countLabel`, обновить `natAssistant.articles.createActivity` при необходимости).

*(Компоненты `GameTypes.vue`, `ActivityTypePicker.vue`, `TrashActivities.vue`, `LibraryBrowser.vue`, `takenEditPath.ts` работают автоматически через `ACTIVITY_KINDS`, `ACTIVITY_TYPE_ORDER`, `ACTIVITY_COUNT_KEYS` и `editActivityPath`.)*

---

## Files to Create

### Shared (`packages/shared`)
- `packages/shared/missing-letters/normalize.ts` — `normalizeMissingLettersAnswer`, `isMissingLettersMatch`, `toCodePoints`, `splitByGaps`, `extractGapAnswers`, `mergeLetterIndicesToGaps`, `remapGapsOnTextEdit`.
- `packages/shared/missing-letters/distractors.ts` — словарь орфографических пар и буквосочетаний (`ru`, `en`, `de`, `fr`), учёт регистра, скрипт-фоллбэк, чистая функция `suggestDistractors(target, locale?)`.
- `packages/shared/missing-letters/index.ts` — публичный API `@nataskium/shared/missing-letters`.
- `packages/shared/missing-letters/missingLetters.test.ts` — unit-тесты нормализации, слияния соседних букв, `splitByGaps`, `remapGapsOnTextEdit`, `suggestDistractors` на всех 4 языках.
- `packages/shared/schemas/missingLetters.ts` — все константы и Zod-схемы (`missingLettersContentSchema`, `missingLettersInputSchema`, `missingLettersResponseSchema`, `playMissingLettersResponseSchema`, `playMissingLettersCheckInputSchema/ResponseSchema`, `playMissingLettersFinishInputSchema/ResponseSchema`).
- `packages/shared/schemas/missingLetters.test.ts` — unit-тесты валидации (границы, наложения/смежность, не-буквы, полностью скрытое слово, NFC, дистракторы, `.strict()` против утечки).

### Backend (`apps/api`)
- `apps/api/prisma/migrations/<timestamp>_add_missing_letters_activity/migration.sql` — обновление `quizzes_type_check` и добавление `quizzes_missingletters_questions_check`.
- `apps/api/src/features/missingLetters/types.ts`
- `apps/api/src/features/missingLetters/infrastructure/missingLettersRepository.ts`
- `apps/api/src/features/missingLetters/application/missingLettersErrors.ts`
- `apps/api/src/features/missingLetters/application/missingLettersImages.ts`
- `apps/api/src/features/missingLetters/application/createMissingLetters.ts`
- `apps/api/src/features/missingLetters/application/getMissingLetters.ts`
- `apps/api/src/features/missingLetters/application/updateMissingLetters.ts`
- `apps/api/src/features/missingLetters/application/deleteMissingLetters.ts`
- `apps/api/src/features/missingLetters/presentation/missingLettersRoutes.ts`
- `apps/api/src/features/missingLetters/index.ts`
- `apps/api/src/features/play/application/checkMissingLetters.ts`
- `apps/api/src/features/play/application/finishMissingLetters.ts`
- `apps/api/tests/integration/missingLetters.int.test.ts` — интеграционные тесты БД CHECK, CRUD, изоляция учителя, картинки, `/play` без утечки ответов, `check`, `finish`, `library` (list/thumbnail/play/take), AI parser.

### Frontend (`apps/web`)
- `apps/web/app/pages/teacher/missing-letters/new.vue` — тонкий Nuxt-маршрут.
- `apps/web/app/pages/teacher/missing-letters/[id].vue` — тонкий Nuxt-маршрут.
- `apps/web/src/pages/MissingLettersEditorPage.vue` — страница ФСД.
- `apps/web/src/entities/missing-letters/types.ts`
- `apps/web/src/entities/missing-letters/newMissingLetters.ts`
- `apps/web/src/entities/missing-letters/missingLettersApi.ts`
- `apps/web/src/entities/missing-letters/missingLettersPlayApi.ts`
- `apps/web/src/entities/missing-letters/index.ts`
- `apps/web/src/widgets/missing-letters-editor/store.ts` — Pinia store (**необходим**: передача черновика из `/teacher/ai`, handover `new → :id`, `isDirty`, кэш `imageUrls`/`sourceFiles`, сохранение черновиков при переключении `words ↔ text`).
- `apps/web/src/widgets/missing-letters-editor/missingLettersErrors.ts`
- `apps/web/src/widgets/missing-letters-editor/MissingLettersEditor.vue`
- `apps/web/src/widgets/missing-letters-editor/components/LetterGapPicker.vue` — интерактивные плитки-буквы с кликом и автосклейкой 1–4 соседних букв.
- `apps/web/src/widgets/missing-letters-editor/components/GapChoicesEditor.vue` — автоподбор + ручная правка 1–3 дистракторов на пропуск.
- `apps/web/src/widgets/missing-letters-editor/components/WordCardEditor.vue` — карточка слова (ввод, плитки, подсказка, `ImageField`, варианты).
- `apps/web/src/widgets/missing-letters-editor/MissingLettersEditor.test.ts`
- `apps/web/src/widgets/missing-letters-editor/index.ts`
- `apps/web/src/widgets/missing-letters-play/store.ts` — Pinia store (**необходим**: состояние сессии, переходы между карточками, таймер, результаты и review, `dispose()`).
- `apps/web/src/widgets/missing-letters-play/useMissingLettersPlayTimer.ts`
- `apps/web/src/widgets/missing-letters-play/MissingLettersPlay.vue`
- `apps/web/src/widgets/missing-letters-play/components/WordsPlayStage.vue`
- `apps/web/src/widgets/missing-letters-play/components/TextPlayStage.vue`
- `apps/web/src/widgets/missing-letters-play/components/MissingLettersResult.vue`
- `apps/web/src/widgets/missing-letters-play/MissingLettersPlay.test.ts`
- `apps/web/src/widgets/missing-letters-play/index.ts`

---

## Steps (пофазное внедрение с контрольными точками)

### Фаза 1: Shared-логика, Zod-схемы и миграция БД

#### 1.1 Чистый модуль `@nataskium/shared/missing-letters` [medium]
- Слой: `packages/shared/missing-letters/`.
- Реализовать:
  - `normalizeMissingLettersAnswer(raw)` (`NFC → trim → toLowerCase`, строго `ё !== е`, `ß !== ss`) и `isMissingLettersMatch(student, expected)`.
  - `toCodePoints(text)` (с предварительным `.normalize('NFC')`), `splitByGaps(text, gaps)` → `segments[]`, `extractGapAnswers(text, gaps)` → `string[]`.
  - `mergeLetterIndicesToGaps(selectedIndices)` — объединяет смежные кликнутые индексы в интервалы `{ start, end }`.
  - `remapGapsOnTextEdit(oldText, newText, oldGaps)` — сохраняет нетронутые пропуски при правке текста/слова.
  - `suggestDistractors(target, locale?)` — детерминированный подбор 1–2 правдоподобных орфографических дистракторов для `ru`/`en`/`de`/`fr` (буквосочетания `нн/н`, `тся/ться`, `ie/ei`, `ß/ss`, `é/è/ê`, `о/а`, `е/и`, `з/с`, звонкие/глухие, мягкий/твёрдый знак) + учёт заглавной буквы + фоллбэк по алфавиту (кириллица/латиница).
- Добавить export в `packages/shared/package.json`.
- Написать unit-тесты `missingLetters.test.ts`.

#### 1.2 Zod-схемы, маршруты и реестр типов в `packages/shared` [medium]
- Слой: `packages/shared/schemas/`, `packages/shared/routes/`.
- Добавить `'missingletters'` в `ACTIVITY_KINDS` и `MISSING_LETTERS_ACTIVITY`.
- Создать `packages/shared/schemas/missingLetters.ts` по образцу `shortAnswer.ts` и `fillBlanks.ts`:
  - `missingLettersContentSchema` (дискриминированный union по `format: 'words' | 'text'` с проверками `answerMode`, границ, не-букв, видимых букв, несмежности, уникальности дистракторов и уникальности `imageId` в `words`).
  - `missingLettersInputSchema` (на `quizBaseSettingsSchema` + `shuffleQuestions` + `content` + `refineCustomGradingScale`; в `text` принудительно `shuffleQuestions: false`).
  - `missingLettersResponseSchema`, `playMissingLettersResponseSchema` (`.strict()`), `playMissingLettersCheckInputSchema/ResponseSchema`, `playMissingLettersFinishInputSchema/ResponseSchema`.
- Обновить `playActivity.ts`, `library.ts`, `ai.ts`, `schemas/index.ts`, `gamePages.ts`, `teacherPages.ts`.
- Написать unit-тесты `schemas/missingLetters.test.ts`.

#### 1.3 Миграция Prisma (`HIGH RISK`) [small]
- Слой: `apps/api/prisma/`.
- Обновить комментарий в `apps/api/prisma/schema.prisma`.
- Создать SQL-миграцию:
  - пересоздать `quizzes_type_check` с добавлением `'missingletters'`;
  - добавить `quizzes_missingletters_questions_check` (проверка `answerMode`, `format = 'words'` с 2..20 `items` или `format = 'text'` с `text` 2..2000 символов и 2..20 `gaps`).
- **Контрольная точка Фазы 1:** `npm run typecheck -w @nataskium/shared`, `npm run test -w @nataskium/shared`, применение миграции на `db-test`.

---

### Фаза 2: Backend API, библиотека, игра, AI и тесты

#### 2.1 CRUD-фича `apps/api/src/features/missingLetters/` [medium]
- Слои: `infrastructure/` → `application/` → `presentation/` (3 слоя, по одному файлу на use-case, `make…` фабрики, паттерн `features/shortAnswer`).
- `missingLettersRepository.ts`: `countByTeacher`, `groupExists`, `findOwned`, `create`, `updateOwned`, `softDeleteOwned`, `findByShareToken` (все с `type: MISSING_LETTERS_ACTIVITY, deletedAt: null`).
- `missingLettersImages.ts`: сбор `imageId` из `content.items` при `format === 'words'` (для `text` — пустой массив), транзакционная привязка/отвязка `QuizImage` и очистка файлов.
- 4 use-case файла: `createMissingLetters.ts`, `getMissingLetters.ts`, `updateMissingLetters.ts`, `deleteMissingLetters.ts`.
- `missingLettersRoutes.ts`: `/api/missing-letters`, Bearer auth, `teacherActivityLimiters`, подстановка `imageUrl` в ответ кабинета, одинаковый 404 на чужой/удалённый/другой-тип `:id`.

#### 2.2 Игра (`/api/play` и `/api/library/play`) [medium]
- Слой: `apps/api/src/features/play/`.
- `getPlayActivity.ts`: добавить `toPlayMissingLettersResponse` (разрезка на `segments`, CSPRNG `secureShuffle` для `choices`, без ответов и без `gapLength` / `imageId`) и ветку загрузки по `shareToken`.
- `checkMissingLetters.ts`: проверка одного слова (`words` + `showAnswers: true`, иначе 404; 409 при конфликте `version`).
- `finishMissingLetters.ts`: проверка плоского массива `answers` длины `totalGaps`, расчёт процента и оценки через `summarizeQuiz`, возврат `review` только при `showAnswers: true`.
- Подключить маршруты в `playRoutes.ts` и `libraryPlayRoutes.ts` (под общими лимитерами `check` и `finish`).

#### 2.3 Списки, миниатюры, библиотека («Взять себе») [medium]
- Обновить SQL-запросы в `quizRepository.ts` (`listByTeacher`, `listTrashedByTeacher`) и `libraryRepository.ts` (`list`) для подсчёта `questionCount` (общее число пропусков) и выборки `head`.
- Обновить `activityThumbnail.ts`: из `head` собрать маскированные `segments` (без скрытых букв!), `hint`, `imageUrl`, `gapCount`.
- Обновить `takeLibraryQuiz.ts`: добавить `takeMissingLetters` с ремаппингом и копированием картинок (в `words` режиме) в непубличную копию учителя (`isPublic: false`, ADR-0005).

#### 2.4 ИИ-генерация, ассистент Нат и `app.ts` [medium]
- `buildActivityPrompt.ts`: системные промпты для `words` (`{"title","items":[{"word":"мол[о]ко","hint":"...","distractors":[["а","е"]]}]}`) и `text` (`{"title","text":"В лесу р[а]стёт...","distractors":[["о"]]}`).
- `parseActivityOutput.ts`: разбор `[...]` внутри слов в индексы `{ start, end }`, проверка правил (1–4 буквы, несмежность, не всё слово скрыто), автоподстановка дистракторов через `suggestDistractors()` если `answerMode === 'choices'` и модель не дала валидных дистракторов, финальная валидация `aiGenerateResponseSchema`.
- `buildAssistantPrompt.ts`: обновить `PLATFORM_FACTS` (13 типов).
- `app.ts`: связать все зависимости в composition root.

#### 2.5 Интеграционные и unit-тесты API [medium]
- Написать `apps/api/tests/integration/missingLetters.int.test.ts`:
  - DB `CHECK` (валидные и невалидные JSON для `words`/`text`);
  - CRUD + изоляция другого учителя (404) + общий лимит 100 заданий + привязка/удаление картинок;
  - `GET /api/play/:token` — проверка отсутствия скрытых букв, `distractors`, `imageId`, `gapLength` в JSON; перемешивание `choices`;
  - `check` (404 при `showAnswers: false` и при `format: 'text'`, 409 при старой `version`, строгая проверка `ё !== е`, регистр NFC);
  - `finish` (оценка по каждому пропуску `correctGaps / totalGaps`, `null` = 0, встроенная и кастомная шкалы, `review` скрыт при `showAnswers: false`);
  - библиотека (`GET /api/library?type=missingletters`, миниатюра без утечки букв, `/api/library/play/:number`, `POST /take` с копированием картинок).
- **Контрольная точка Фазы 2:** `npm run typecheck -w @nataskium/api`, `npm run test -w @nataskium/api`, `npm run test:integration -w @nataskium/api` (с одобрения пользователя).

---

### Фаза 3: Frontend (FSD, mobile-first 375px)

#### 3.1 Сущности и реестры (`entities/`) [small]
- Создать `apps/web/src/entities/missing-letters/` (`types.ts`, `newMissingLetters.ts`, `missingLettersApi.ts`, `missingLettersPlayApi.ts`, `index.ts`).
- Обновить `entities/activity/`: `activityTypes.ts`, `GameTypePreview.vue`, `ActivityThumbnail.vue`.
- Обновить `widgets/my-activities/useMyActivities.ts` (`REMOVE_APIS`).

#### 3.2 Виджет редактора `widgets/missing-letters-editor/` [large]
- Вёрстка **строго mobile-first (375px)**, без `v-html`, BEM в `<style scoped lang="scss">`, `rgb(var(--rgb-*) / alpha)`, touch-цели ≥ 44px, `font-size: 16px` в инпутах.
- `store.ts`: управление черновиком (с раздельным хранением `wordsDraft` и `textDraft` при переключении формата, сохранением кастомных `distractors` при переключении `choices ↔ keyboard`), `validate()`, `save()`, `load()`, `applyGeneratedDraft()`, `applyInlineGenerated()`, `imageUrls`/`sourceFiles`.
- `components/LetterGapPicker.vue`:
  - Отображает буквы слова/текста как кликабельные кнопки-плитки (`aria-pressed`), не-буквы (пробелы, пунктуация) — как обычный текст.
  - Клик по соседней букве объединяет их в один пропуск (визуальная общая рамка, до 4 букв подряд); повторный клик снимает выделение и при необходимости разделяет группу.
  - Защита от скрытия всех букв слова и от превышения лимита пропусков с понятной подсказкой.
- `components/GapChoicesEditor.vue`:
  - Показывается при `answerMode === 'choices'`.
  - Для каждого пропуска: бейдж правильной буквы/сочетания + 1–3 поля дистракторов (заполнены автоматически через `suggestDistractors`), кнопки «+ вариант», удаления (если > 1) и «Подобрать автоматически».
- `components/WordCardEditor.vue`: поле слова, `LetterGapPicker`, поле подсказки, `ImageField`, `GapChoicesEditor`, кнопки перемещения и удаления.
- `MissingLettersEditor.vue` на базе `EditorWorkspace`:
  - `#meta`: название + `GroupSelect`.
  - `#main`: переключатель формата **«Список слов» / «Связный текст»**, контент активного формата, `AiInlineGenerator`.
  - `#settings`: переключатель способа ответа **«Ввод с клавиатуры» / «Выбор из вариантов»** + `<ActivitySettings kind="missingletters" :show-shuffle="store.activity.format === 'words'" />`.
  - `#actions`: валидация, статус сохранения, `AppConfirmDialog` при уходе с несохранёнными изменениями.
- Создать `pages/MissingLettersEditorPage.vue` и тонкие `app/pages/teacher/missing-letters/{new,[id]}.vue`.

#### 3.3 Виджет игры `widgets/missing-letters-play/` и `PlayPage` [large]
- Вёрстка **строго mobile-first (375px)** внутри `IntroPlayer`, без `v-html`, `PlayTimerPortal` + `PlayTimer`, звуки (`usePlayerSound`), пауза (`usePlayerPause`), `usePlayerScrollRelease`.
- `store.ts`: инициализация из `initial` (без повторного GET), перемешивание порядка слов на клиенте при `shuffleQuestions && format === 'words'` с обратным маппингом индексов при `check`/`finish`, хранение ответов по плоскому индексу пропуска, обработка 409 (`changed`) и сетевых ошибок (`failed` + retry).
- `components/WordsPlayStage.vue`:
  - По одной карточке с `EntranceCard`, картинкой (если есть), подсказкой (если есть) и словом с встроенными пропусками.
  - `keyboard`: встроенные `<input>` с `autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"`, автофокус на первый пропуск, `Enter` переводит на следующий пропуск или отправляет ответ.
  - `choices`: при 1 пропуске в слове — 2–4 крупные кнопки выбора сразу под словом; при 2+ пропусках — выбор активного пропуска и панель вариантов под словом с автопереходом к следующему пустому пропуску.
  - Стрелки назад/вперёд и счётчик `1 / N`, кнопка «Проверить» / «Дальше» / «Завершить».
- `components/TextPlayStage.vue`:
  - Связный текст на одном экране, пропуски встроены прямо внутрь слов без переноса середины слова (`white-space: nowrap` на слово с пропуском).
  - `keyboard`: встроенные компактные инпуты + прогресс «Заполнено X из Y» + кнопка «Проверить».
  - `choices`: клик по пропуску выделяет его и показывает панель 2–4 вариантов внизу/рядом; выбор варианта заполняет пропуск и переводит фокус на следующий незаполненный пропуск.
- `components/MissingLettersResult.vue`:
  - Процент, оценка (если включена шкала), пометка о выходе времени, кнопка «Пройти ещё раз».
  - При `review` (`showAnswers: true`): разбор всех слов или полного текста с подсветкой верных (зелёный) и неверных/пустых (оранжевый + правильные буквы рядом). При `showAnswers: false` — сообщение, что ответы скрыты.
- Обновить `PlayPage.vue`, `AiActivityForm.vue`, `AiInlineGenerator.vue`, `TeacherAiPage.vue`.

---

### Фаза 4: Локализация, тесты фронтенда и финальная проверка

#### 4.1 Переводы во всех 4 локалях (`ru`, `en`, `de`, `fr`) [medium]
- Добавить все ключи в `apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts`.
- Проверить терминологию в `ru.ts`: строго **«учащийся»** (не «ученик») и **«страница задания»**.
- После правок локалей перезапустить `docker restart nataskium-web-1` (HMR их не подхватывает).

#### 4.2 Тесты, аудит и визуальная проверка [medium]
- Unit/component тесты `MissingLettersEditor.test.ts` (клик по буквам, слияние соседних, переключение `words ↔ text`, автоподбор + правка дистракторов) и `MissingLettersPlay.test.ts` (прохождение `words`/`text` × `keyboard`/`choices`, `showAnswers: true/false`, таймер).
- Проверить `npm run lint`, `npm run typecheck`, `npm audit`.
- Визуальная проверка на 375px в браузере (редактор, игра в обоих форматах и режимах, библиотека, карточка на главной, превью в «Моих заданиях» и «Корзине»).
- Code review перед коммитом.

---

## Risks & Edge Cases

1. **HIGH RISK — Prisma-миграция (`quizzes_type_check`, `quizzes_missingletters_questions_check`):** изменяет ограничения на основной таблице `quizzes`. Необходима проверка на `db-test` со всеми существующими миграциями и тестами до деплоя; обратная совместимость со старыми строками обеспечивается условием `type <> 'missingletters' OR (...)`.
2. **Утечка правильных букв или их количества:**
   - В `/api/play/:token`, `/api/library/play/:number` и `thumbnail` запрещено передавать `word`, `text`, `gaps`, `distractors`, `imageId` и `gapLength`.
   - Защита: `.strict()` на Zod-схемах публичных ответов + отдельный интеграционный тест на отсутствие секретных ключей/букв в raw JSON.
3. **Unicode NFD vs NFC (буфер обмена macOS, диакритика, `й`/`ё`):** без нормализации до индексации буква `й` распадалась бы на 2 плитки. Защита: обязательная NFC-нормализация на вводе в редакторе, в `toCodePoints()` и в Zod `.overwrite()`.
4. **Немецкая `ß` и русская `ё`:** `.toUpperCase().toLowerCase()` превратило бы `ß` в `ss`, а замена `ё → е` сломала бы орфографические диктанты. Защита: `normalizeMissingLettersAnswer` делает только `NFC + trim + toLowerCase()`.
5. **Перенос слов с пропусками на узком экране (375px):** если внутри слова стоит `<input>` или кнопка пропуска, браузер может разорвать слово по границе тега. Защита: оборачивать каждое слово, содержащее пропуск(и), в `<span class="...__word">` с `white-space: nowrap` (для очень длинных слов > 20 символов — `overflow-wrap: anywhere` на контейнере).
6. **Soft delete и картинки (`words` формат):** по существующему паттерну `shortAnswer` / `quiz` при мягком удалении картинки отвязываются и удаляются сразу (`deleteMissingLetters`); при «Взять себе» из библиотеки картинки копируются под новыми UUID (`remapMissingLettersImages`), чтобы удаление аккаунта автора не ломало чужие копии.
7. **Принятый риск подбора ответов при `showAnswers: false`:** как в ADR-0013 / ADR-0016, без сохранения попыток на сервере возможен последовательный подбор пропусков через `finish` в рамках IP rate limit (120/мин). Дополнительную защиту (состояние попыток) не вводим — это ограничение v1.
8. **Влияние изменений `packages/shared`:** добавление элемента в `ACTIVITY_KINDS` требует синхронного обновления всех `Record<ActivityKind, ...>` и `assertNever`-веток в `apps/api` и `apps/web` (все перечислены в «Files to Modify»).
9. **Новые зависимости:** **не требуются (0 новых пакетов)** — `npm audit` не затрагивается.
10. **Анимации Ната (`src/shared/nat/`) и результаты учеников:** не затрагиваются; персональные данные учеников не собираются и не сохраняются.

---

## Open Questions

1. **Максимальная длина одного пропуска (`3` или `4` буквы)?** В требованиях указано «1 букву или 2–3 подряд (удобно для `н/нн`, `-тся/-ться`, `ei/ie`)». Но `-ться` состоит из **4** букв. В плане заложен максимум **`4`** (`MAX_MISSING_LETTERS_GAP_LENGTH = 4`) — подтверди, оставляем `4` или ограничиваем строго `3` (тогда в `-ться` придётся скрывать `ьс` или `ь`)?
2. **Поддержка `ImageField` (картинок) в режиме «Список слов»:** в плане картинки включены опционально (полный цикл с `QuizImage` и копированием в библиотеке, как в `short-answer`). Если в v1 хочется упростить первую поставку и обойтись только текстом слова + подсказкой (как в `anagram`), скажи — это уберёт работу с `QuizImage` и транзакциями.
3. **Опция «Перемешивать слова» (`shuffleQuestions`) в режиме `words`:** в плане она включена для `words` (и скрыта для `text`). Подтверждаешь, что нужна?
4. **Проверка `ё` / `е`:** в плане зафиксировано строгое сравнение (`ё !== е`) как оптимальное для орфографии. Нужно ли оставить так без настроек в v1?
5. **Автопереход в `words` + `choices`:** когда в слове всего 1 пропуск и режим `choices`, выбор варианта сразу отправляет ответ (как в `quiz` с 1 ответом) или учащийся всё равно нажимает кнопку «Проверить» (меньше случайных мискликов, единообразно со словами с 2+ пропусками)?
