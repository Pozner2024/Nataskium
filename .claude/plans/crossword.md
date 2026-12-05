# Plan: Активность «Кроссворд» (`crossword`)

## Goal
Реализовать полный стек нового типа задания «Кроссворд» (`crossword`) — от чистых схем, нормализации и генератора сетки в `packages/shared`, миграции БД и эндпоинтов `apps/api` (CRUD, игра с проверкой слова на лету без утечки ответов, библиотека, AI-генерация) до мобильного редактора с превью/«Пересобрать сетку» и мобильного плеера в `apps/web`.

---

## Анализ существующих паттернов в репозитории

По результатам исследования кода подтверждены следующие соглашения (на которые опирается план):

1. **Единая таблица `quizzes` (ADR-0013, ADR-0016, `apps/api/prisma/schema.prisma`)**:
   - Все типы заданий (`quiz`, `matching`, `truefalse`, `fillblanks`, `groupsort`, `anagram`, `flippairs`) хранятся в `quizzes`: колонка `type` + JSONB-колонка `questions`.
   - `quizzes_type_check` и per-type CHECK-ограничения задаются вручную в SQL-миграциях Prisma и дублируют константы `packages/shared/schemas`.
   - **Критичная деталь для объект-формата в `questions`:** как и в `fillblanks` (`{ segments, blanks }`), если у `crossword` в `questions` лежит объект (`{ width, height, words }`), нужно добавить ветки `WHEN type = ${CROSSWORD_ACTIVITY}` для `questionCount` и `head` в **обоих** сырых SQL-запросах:
     - `apps/api/src/features/quizzes/infrastructure/quizRepository.ts` (`listByTeacher`)
     - `apps/api/src/features/library/infrastructure/libraryRepository.ts` (`list`)
     Без этого `jsonb_typeof(questions) = 'array'` вернёт `NULL` и сломает парсинг `listRowSchema` ошибкой 500.

2. **Контракт типа и строгие проверки (ADR-0017)**:
   - В `packages/shared/schemas/playActivity.ts` и `packages/shared/schemas/library.ts` стоят compile-time проверки `AssertEqual<..., ActivityKind>`.
   - В `apps/api/src/shared/application/activityThumbnail.ts`, `apps/api/src/features/library/application/takeLibraryQuiz.ts`, `apps/api/src/features/ai/application/buildActivityPrompt.ts`, `apps/web/src/pages/PlayPage.vue`, `apps/web/src/entities/activity/ActivityThumbnail.vue` и `GameTypePreview.vue` используются исчерпывающие `switch` с `assertNever`.
   - Таблицы в `Record<ActivityKind, ...>` (`GAME_TYPE_SLUGS`, `NEW_ACTIVITY_PATHS`, `EDIT_ACTIVITY_PATHS`, `AI_ITEM_COUNT_BOUNDS`, `ACTIVITY_TYPES`, `ACTIVITY_COUNT_KEYS`, `REMOVE_APIS`, `RULES_KEYS`) также не дадут забыть новый тип на этапе `typecheck`.

3. **Серверная проверка и `showAnswers` (`apps/api/src/features/play/`)**:
   - `GET /api/play/:shareToken` и `GET /api/library/play/:number` собирают строгий публичный ответ (`.strict()` в Zod), полностью исключающий правильные ответы.
   - `POST .../check` (`checkAnswer`, `checkTrueFalse`, `checkAnagram`) находится под `PLAY_LIMITS.check` (600/мин/IP), проверяет `version` (409 при расхождении) и по текущему контракту возвращает **404, если `showAnswers === false`** (`if (!activity.showAnswers) throw playQuizNotFound()`).
   - `POST .../finish` (`finishAnagram`, `finishTrueFalse`, `finishMatching`, `finishFillBlanks`) под `PLAY_LIMITS.finish` (120/мин/IP) принимает массив ответов (с `null` для неотвеченных/неполных), считает оценку через `summarizeQuiz(points, gradingScale)` (`QUESTION_POINTS = 60` за каждое верное слово, 0 за неверное/пустое) и возвращает `review` **только при `showAnswers: true`**.

4. **AI-генерация (ADR-0020)**:
   - Контракт в `packages/shared/schemas/ai.ts`, промпты и парсер в `apps/api/src/features/ai/application/{buildActivityPrompt,parseActivityOutput}.ts`.
   - Фронтенд: `AiActivityForm` (`/teacher/ai` → `TeacherAiPage.vue`) и `AiInlineGenerator` (внутри редактора). Сгенерированный черновик кладётся в Pinia-store редактора (`applyGeneratedDraft` / `applyInlineGenerated`).

5. **Фронтенд (ФСД + Nuxt)**:
   - Строгие импорты только через `index.ts` слайсов (контролируется ESLint `no-restricted-imports` в `apps/web/eslint.config.mjs`).
   - Тонкие маршруты в `apps/web/app/pages/`, страницы в `apps/web/src/pages/`, виджеты в `src/widgets/`, сущности в `src/entities/`.
   - Mobile-first вёрстка (375px), BEM в `<style scoped lang="scss">`, цвета с прозрачностью `rgb(... / alpha)`, адаптивные брейкпоинты `@include tablet` / `@include desktop` только там, где действительно нужно (на первом этапе — mobile-first).
   - Проигрыватель внутри `IntroPlayer.vue`, использующий CSS-токены темы `--g-*`.

---

## Архитектура данных и правила нормализации

### 1. Нормализация слов и обработка Unicode (`RU / EN / DE / FR`)
- **Правила ввода слова (`crosswordWordTextSchema`)**:
  - `.trim().normalize('NFC')`
  - Без пробелов (`!/\s/.test(text)`)
  - Только буквы Unicode: `/^\p{L}+$/u` (запрещает пробелы, дефисы, знаки препинания, цифры, управляющие/bidi-символы, суррогаты через `hasNoUnsafeChars`).
  - Длина по ячейкам сетки: раскладываем в `[...text.normalize('NFC').toUpperCase()]`; длина **от 2 до 20** (`CROSSWORD_WORD_MIN_LENGTH = 2`, `CROSSWORD_WORD_MAX_LENGTH = 20`). Проверка после `.toUpperCase()` (как в `anagram.ts`) гарантирует, что немецкая `ß` (превращается в `SS`) не вылезет за лимит в 20 клеток.
  - В отличие от анаграмм, требование `>= 2` разных букв не нужно.
- **Ключ сравнения и пересечений `crosswordKey(text: string): string`**:
  ```ts
  text
    .normalize('NFC')
    .trim()
    .toUpperCase()
    .toLowerCase()
    .replace(/ё/g, 'е')
  ```
  - **Почему именно так:**
    - `toUpperCase().toLowerCase()` переводит немецкую `ß` → `SS` → `ss`, совпадая с клетками сетки `S` + `S`.
    - `.replace(/ё/g, 'е')` нормализует русские `ё`/`Ё` ↔ `е`/`Е`:
      1) слова с `ё` и `е` могут пересекаться (стандарт русских кроссвордов);
      2) ученику на телефоне (где `ё` спрятана под долгим нажатием `е`) засчитывается ответ с `е`, и наоборот.
    - **Диакритика DE/FR (`ä/ö/ü`, `é/è/ê/ë/à/â/ç/œ`) НЕ удаляется** (используется NFC, а не NFD + удаление `\p{Mn}`), так как в изучении иностранных языков диакритика меняет смысл слов (`schon`/`schön`, `ou`/`où`), а удаление `\p{Mn}` также исказило бы русское `й` → `и`.
  - Внутри одного задания все слова должны быть уникальны по `crosswordKey` (`Duplicate word`).

### 2. Формат хранения в БД (`quizzes.questions` JSONB)
Храним объект:
```ts
{
  width: number,   // 2..32 (MAX_CROSSWORD_GRID_SIZE)
  height: number,  // 2..32
  words: Array<{
    word: string,          // исходное слово учителя (NFC, 2..20 букв)
    clue: string,          // обязательная текстовая подсказка (1..200 символов)
    row: number,           // 0..height-1
    col: number,           // 0..width-1
    direction: 'across' | 'down',
  }> // 3..15 элементов (MIN_CROSSWORD_WORDS = 3, MAX_CROSSWORD_WORDS = 15)
}
```
- **Почему `number` не хранится в JSONB (вычисляется детерминированно):**
  Номера слов в кроссворде (`1, 2, ...`) однозначно определяются сортировкой стартовых клеток `(row, col)` сверху вниз, слева направо (если из одной клетки начинаются и слово по горизонтали, и слово по вертикали, они делят один номер). Вычисление через чистую функцию `assignCrosswordNumbers(words)` в `packages/shared/crossword` исключает рассинхрон номеров между БД, редактором и плеером.
- **Серверная и shared-валидация раскладки (`validateCrosswordLayout`)**:
  В `superRefine` для `crosswordContentSchema` и `crosswordInputSchema` проверяются все инварианты геометрии:
  1. `3 <= words.length <= 15`, уникальность по `crosswordKey`.
  2. Все слова внутри `[0, width) × [0, height)`, причём ограничивающий прямоугольник прижат к `(0, 0)` (`minRow === 0`, `minCol === 0`, `maxRow === height`, `maxCol === width`).
  3. Не более одного слова с одинаковыми `(row, col, direction)` и не более одного `across` / одного `down` в каждой клетке (два горизонтальных слова не могут накладываться).
  4. На каждом пересечении `across` и `down` буквы совпадают по `crosswordKey` (с учётом `ё`/`е` и `ß`→`ss`).
  5. **Классические правила смежности (без слипания слов):**
     - Перед началом и сразу после конца слова вдоль его оси клетка пуста (иначе два слова слились бы в одну линию).
     - Боковые соседи клетки слова `(r, c)` вдоль перпендикулярной оси могут быть заняты только если сама клетка `(r, c)` является пересечением (в ней проходит слово перпендикулярного направления). Это запрещает «параллельное прилипание» слов без пересечения.

### 3. База данных и миграция (ВЫСОКИЙ РИСК)
- Файл: `apps/api/prisma/migrations/<timestamp>_add_crossword_type/migration.sql`
  - **Внимание:** Миграция высокого риска (у Prisma нет автоматического down-отката).
  - Обновить `quizzes_type_check` (добавить `'crossword'`).
  - Добавить `quizzes_crossword_questions_check`:
    ```sql
    ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_crossword_questions_check"
      CHECK (
        "type" <> 'crossword'
        OR (
          jsonb_typeof("questions") = 'object'
          AND jsonb_typeof("questions"->'words') = 'array'
          AND jsonb_array_length("questions"->'words') BETWEEN 3 AND 15
          AND jsonb_typeof("questions"->'width') = 'number'
          AND jsonb_typeof("questions"->'height') = 'number'
        )
      );
    ```
  - В шапке миграции зафиксировать ручной SQL-откат (как в ADR-0013 / ADR-0016) и правило отката кода: сначала скрыть строки `type = 'crossword'` (`UPDATE quizzes SET deleted_at = now(), is_public = false WHERE type = 'crossword' AND deleted_at IS NULL`, сохранив список ID до 30-дневного purge), т.к. старый код не знает тип `'crossword'`.
  - Порядок деплоя: миграция → API и Web вместе.
- **ADR:** рекомендуется создать новый ADR `docs/adr/0022-crossword-activity.md` — для фиксации модели проверки на лету, поведения пересечений, обработки несвязных слов и `ё`/`е` нормализации.

---

## Алгоритм генерации сетки (`packages/shared/crossword/`)

Живёт в `packages/shared/crossword/` (без внешних зависимостей — переиспользуется и в редакторе `apps/web`, и на сервере `apps/api`/тестах).

1. **Вход и детерминизм:**
   `generateCrosswordLayout(items: readonly { word: string; clue: string }[], seed = 1)`
   - Использует простой встроенный PRNG (`createSeededRandom` по схеме Park–Miller как в `apps/web/src/shared/lib/random.ts`).
   - Одинаковые `items` + `seed` всегда дают идентичный результат.
   - Кнопка **«Пересобрать сетку»** в редакторе подбирает следующий `seed`, гарантирующий отличающуюся сигнатуру раскладки (до нескольких попыток перебора seed, если среди `items` есть альтернативные пересечения).

2. **Многостартовая эвристика (`K = 12` проходов на один вызов, время < 5 мс для ≤ 15 слов):**
   - Для каждого слова берём массив ячеек `[...word.normalize('NFC').toUpperCase()]` и массив ключей `[...crosswordKey(word)]`.
   - Первое слово: выбирается из самых длинных / с наибольшим потенциалом пересечений (с рандомизацией через seed среди топ-кандидатов), ставится в `(0, 0)` горизонтально или вертикально (зависит от seed).
   - Последующие слова:
     - Ищем все валидные позиции `(row, col, direction)` пересечения с уже поставленными словами, проходящие правила смежности и совпадения букв по ключу.
     - Сортируем кандидаты по эвристике: больше новых пересечений → меньше прирост площади bounding box → ближе соотношение сторон `width : height` к квадрату (`|width - height|`). Seed вносит контролируемый разброс между лучшими кандидатами, чтобы «Пересобрать сетку» давало заметно разные раскладки.
     - Если слово на текущем шаге не пристроилось — откладываем на повторный проход (после постановки других слов могут появиться новые буквы-якоря).
   - Лучший вариант среди `K` проходов выбирается по критерию:
     1) максимум слов в главной связной компоненте (`connectedCount`),
     2) максимум пересечений,
     3) минимум `max(width, height)` и площади `width * height`.

3. **Обработка несвязных слов и ограничение размера (`MAX_CROSSWORD_GRID_SIZE = 32`):**
   - Если у слова нет общих букв ни с одним другим словом (или геометрически невозможно встроить в связную компоненту), такое слово размещается **аккуратным отдельным «островком»** под основной сеткой (или в 2 колонки островков, если ширина/высота подходят к лимиту) с обязательным пустым зазором ≥ 1 клетки, чтобы соблюдались правила смежности и ограничение `width, height <= 32`.
   - Для 15 слов длиной до 20 букв даже в худшем случае полного отсутствия пересечений компактная укладка островков вписывается в 32×32, поэтому алгоритм гарантированно завершается.
   - Функция возвращает: `{ width, height, words, disconnectedCount, intersectionsCount }`.
   - В редакторе при `disconnectedCount > 0` показывается информационное предупреждение (не блокирующее сохранение): учитель видит, какие слова легли без пересечений, и может поменять подбор слов или всё равно сохранить задание.

---

## Поведение оценивания, проверка на лету и UX пересечений

### Ключевая механика (рекомендуемая для подтверждения)
Чтобы совместить **честное школьное оценивание** (без БД-таблицы попыток в v1) с **проверкой каждого слова сразу на лету**:

1. **Режим «Показывать ответы сразу» (`showAnswers: true`, по умолчанию):**
   - Когда ученик заполнил все клетки активного слова, становится активна кнопка **«Проверить слово»** (и клавиша `Enter`).
     *(Почему явная кнопка/Enter лучше авто-срабатывания на последней букве: при случайной опечатке у ученика есть возможность нажать Backspace до фиксации попытки; альтернатива с авто-проверкой вынесена в «Открытые вопросы»).*
   - Клиент отправляет `POST /api/play/:shareToken/crossword/check` (`{ version, wordIndex, answer }`).
   - Сервер сверяет `crosswordKey(answer) === crosswordKey(storedWord.word)` и возвращает **`{ correct: boolean }`** (без `rightWord`, чтобы не подсказать пересекающиеся буквы других ещё не отгаданных слов!).
   - **1 попытка на слово + фиксация при успехе:**
     - **Если `correct === true`:**
       - Все клетки слова становятся зелёными и **фиксируются (locked)** — их нельзя стереть или перезаписать.
       - Клетки пересечений автоматически служат открытыми правильными буквами-опорами для пересекающихся слов! (При вводе соседнего слова курсор автоматически перескакивает зафиксированные клетки или принимает совпадающую букву; Backspace их не стирает).
     - **Если `correct === false`:**
       - Слово помечается в интерфейсе как проверенное с ошибкой (красный бейдж в списке подсказок, повторная проверка этого слова блокируется), а в `checkedAnswers[wordIndex]` фиксируется отправленный учеником ответ (для финального `/finish`).
       - **Критично для пересечений:** клетки ошибочного слова **НЕ блокируются** (кроме тех конкретных клеток, что уже зафиксированы другим *верно* угаданным словом!). Иначе ошибка в одном слове заблокировала бы букву в другом слове, и ученик не смог бы ввести правильное пересекающееся слово. Если ученик позже перезапишет общую клетку при вводе другого слова, зафиксированный ответ первого слова `checkedAnswers[wordA]` остаётся неизменным.
   - Нажатие **«Завершить»** (или истечение таймера) отправляет `POST /api/play/:shareToken/crossword/finish` с массивом `answers` (`checkedAnswers[i]` для уже проверенных слов, собранное слово из сетки для непроверенных полностью заполненных слов, `null` для незаполненных).
   - Ответ `finish`: `{ result, review }` (в `review` для каждого слова — `{ correct, rightWord }`).

2. **Режим «Скрывать ответы» (`showAnswers: false`):**
   - Как и в `quiz`, `truefalse`, `anagram`: маршрут `POST .../crossword/check` возвращает **404** (чтобы нельзя было подсмотреть верность слов по одному до конца игры).
   - Кнопка «Проверить слово» в плеере скрыта; ученик заполняет весь кроссворд и нажимает «Проверить» / «Завершить» один раз в конце, получая только `{ result }` (процент и оценку) без `review`.

---

## API-контракты и безопасность

1. **Учительский CRUD (`/api/crossword` — под `requireAuth` и общими `teacherActivityLimiters`):**
   - `POST /api/crossword` — валидация `crosswordInputSchema`, проверка группы и квоты `MAX_ACTIVITIES_PER_TEACHER = 100`, генерация `shareToken` (16 байт base64url).
   - `GET /api/crossword/:id` — только свои (`teacherId`, `type = 'crossword'`, `deletedAt: null`), иначе 404.
   - `PATCH /api/crossword/:id` — полная перевалидация `crosswordInputSchema` (включая геометрию сетки на сервере!).
   - `DELETE /api/crossword/:id` — soft delete (`deletedAt`).
   - `GET /api/quizzes` (`quizRepository.listByTeacher`) — возвращает `questionCount = words.length` и `head` для миниатюры.

2. **Публичная игра (`/api/play/:shareToken` и `/api/library/play/:number`):**
   - `GET /` → `PlayCrosswordResponse` (`type: 'crossword'`, `title`, `showAnswers`, `version`, `timer`, `introTheme`, `width`, `height`, `words: [{ number, direction, row, col, length, clue }]`). **Никаких букв и слов на клиент не отправляется.**
   - `POST /crossword/check` (лимитер `PLAY_LIMITS.check`): `{ version, wordIndex, answer }` → `{ correct }`. При `showAnswers: false` → 404. При устаревшей `version` → 409.
   - `POST /crossword/finish` (лимитер `PLAY_LIMITS.finish`): `{ version, answers: (string | null)[] }` → `{ result, review? }`. `answers.length !== words.length` → 400.

3. **Библиотека (`/api/library`):**
   - `GET /api/library?type=crossword` — `libraryRepository.list` возвращает `questionCount` и `head`, `toActivityThumbnail` формирует `LibraryThumbnail` вида `{ type: 'crossword', clue: clipText(first.clue), wordCount: row.questionCount }` **без слов и букв**.
   - `POST /api/library/:number/take` (`takeLibraryQuiz.ts`) — копирует `{ width, height, words }` вместе с ответами в непубличную копию учителя (`isPublic: false`).

4. **AI-генерация (`POST /api/ai/generate`):**
   - `AI_ITEM_COUNT_BOUNDS.crossword = { min: 3, max: 15 }`.
   - Вход: `{ kind: 'crossword', prompt, ageRange, count, language }`.
   - Промпт (`CROSSWORD_SYSTEM_PROMPT` в `buildActivityPrompt.ts`): просит у LLM `count` уникальных одиночных слов без пробелов, знаков препинания и цифр (2–20 букв, желательно пересекающихся между собой по буквам) и понятные краткие подсказки (`clue` ≤ 200 символов). **LLM не генерирует 2D-координаты.**
   - Парсер (`parseCrosswordOutput` в `parseActivityOutput.ts`): извлекает JSON, чистит/дедуплицирует по `crosswordKey`, валидирует через `aiGenerateResponseSchema` (`kind: 'crossword'`, `title`, `items: [{ word, clue }]`).

---

## Фронтенд по ФСД (`apps/web`) — Mobile-First (375px)

1. **Слой `entities/crossword/`:**
   - `crosswordApi.ts`, `crosswordPlayApi.ts`, `newCrossword.ts`, `types.ts`, `index.ts`.
   - `entities/activity/`: запись в `ACTIVITY_TYPES` (SVG-иконка сетки кроссворда) и `ACTIVITY_COUNT_KEYS`, SVG-схема в `GameTypePreview.vue`, миниатюра (подсказка + схема пересекающихся пустых клеток) в `ActivityThumbnail.vue`.

2. **Редактор (`widgets/crossword-editor/` + `src/pages/CrosswordEditorPage.vue` + `app/pages/teacher/crossword/{new,[id]}.vue`):**
   - `store.ts`:
     - Содержит `activity` (настройки + `items: { word, clue }[]`), `layout` (`width, height, words`), `seed`, `isDirty` (учитывает и `items`, и `layout`, чтобы пересборка сетки позволяла сохранить новую раскладку!).
     - При редактировании только `clue` координаты не сбрасываются; при изменении состава/текста слов раскладка пересчитывается через `generateCrosswordLayout` (с дебаунсом при наборе в UI и гарантированным пересчётом перед `save()`).
     - Действие `rebuildGrid()`: меняет `seed` и пересобирает раскладку (с обновлением превью).
     - `applyGeneratedDraft` / `applyInlineGenerated` для интеграции с `/teacher/ai` и `AiInlineGenerator`.
   - `CrosswordEditor.vue`:
     - Заголовок, `GroupSelect`, `AiInlineGenerator(kind="crossword")`.
     - Карточки слов (`3..15`): поле «Слово» (max 20, без пробелов) + поле «Подсказка» (max 200, обязательное) + «Удалить» / «+ Добавить слово».
     - Блок превью сетки (`CrosswordPreviewGrid.vue`) с кнопкой **«Пересобрать сетку»**, номерами слов и неблокирующим предупреждением, если есть несвязные слова (`disconnectedCount > 0`).
     - `<ActivitySettings kind="crossword" />`, кнопка сохранения, диалог несохранённых изменений.

3. **Плеер (`widgets/crossword-play/` + `PlayPage.vue`):**
   - **Mobile-first UX (375px) внутри `IntroPlayer`:**
     - **Верхняя панель**: прогресс («Слов проверено: X из Y» или «Заполнено: X из Y» при `showAnswers: false`) + `<PlayTimer>`.
     - **Панель активной подсказки (прилегает к сетке сверху):**
       - Кнопки `[◀]` / `[▶]` для переключения между словами по порядку.
       - Номер, направление («По горизонтали» / «По вертикали»), длина слова и текст текущей подсказки.
       - Кнопка **«Проверить слово»** (появляется, когда `showAnswers: true`, все клетки активного слова заполнены и слово ещё не проверено).
     - **Сетка (`CrosswordGrid.vue`) + скрытый управляемый `<input>` (16px!):**
       - Никаких `<input>` внутри каждой клетки (иначе автозум iOS, прыжки фокуса и баги с Gboard/IME).
       - Клетки — доступные `<button>` с квадратным размером от `34px–40px` (крупнее при малом числе колонок); при ширине сетки > 8–9 колонок контейнер сетки плавно скроллится горизонтально (`overflow-x: auto`) и автоматически прокручивает активное слово/курсор в видимую область.
       - **Скрытый `<input>` (`font-size: 16px`, `opacity: 0`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="done"`):** фокусируется прямо в обработчике `@click` по клетке или подсказке (чтобы iOS/Android гарантированно открыли клавиатуру).
       - **Клик на клетку:** выбирает слово клетки; **повторный клик на клетку пересечения** (или клик на уже активную клетку пересечения) переключает направление `across ↔ down`!
       - **Ввод текста и Backspace:** нормализация NFC + `.toUpperCase()` + `ß`→`SS`; при попадании на зафиксированную (угаданную) клетку курсор автоматически пропускает её вперёд при вводе и назад при Backspace, не стирая подтверждённую букву.
     - **Список подсказок (`CrosswordClues.vue`)**: вкладки/секции «По горизонтали» и «По вертикали», статус каждого слова (`✓` / `✗` / заполнено / пусто), клик фокусирует слово и открывает клавиатуру.
     - **Кнопка завершения внизу** + экран результатов **`CrosswordResult.vue`** (процент, оценка, время, кнопка «Пройти ещё раз», список разбора слов с правильными ответами при `showAnswers: true`).

4. **Переводы (`apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts`):**
   - `gameTypes.crossword.*`, `play.intro.crosswordType`, `play.intro.crosswordHint`, `play.rules.crossword.{step1,step2,step3}`, `aiForm.inlineToggle.crossword`, `aiForm.countLabel.crossword`, `teacher.crosswordSettings.*`, `teacher.crosswordEditor.*`, `crosswordPlay.*`.

---

## Steps

### 1. Shared-ядро: нормализация, генератор сетки, Zod-схемы и маршруты [large]
- `packages/shared/crossword/{normalize,layout,index,crossword.test}.ts`
- `packages/shared/schemas/crossword.ts` + регистрация в `activity.ts`, `playActivity.ts`, `library.ts`, `ai.ts`, `index.ts`, `routes/{gamePages,teacherPages}.ts`.
- Критерий: `npm run typecheck -w @nataskium/shared` и `npm run test -w @nataskium/shared` зелёные.

### 2. Миграция БД и бэкенд-фича `crossword` + библиотека + AI [large]
- Миграция `add_crossword_type` (CHECK-ограничения + комментарии отката), `apps/api/src/features/crossword/`, `quizRepository.ts` + `libraryRepository.ts` (сырой SQL), `activityThumbnail.ts`, `takeLibraryQuiz.ts`, `play` (`getPlayActivity`, `checkCrossword`, `finishCrossword`), `ai` (`buildActivityPrompt`, `parseActivityOutput`), `app.ts`.
- Компактные тесты: 1 unit-файл + 1 integration-файл.
- Критерий: `typecheck`, `test`, `test:integration` зелёные; `GET /api/play/:token` не отдаёт буквы; чужой учитель получает 404.

### 3. Фронтенд: сущность, каталог, редактор с превью сетки и AI [large]
- `entities/crossword/`, `entities/activity/`, `ActivitySettings.vue`, `useMyActivities.ts`, `widgets/crossword-editor/` (включая `CrosswordPreviewGrid.vue` и `store.test.ts`), `TeacherAiPage.vue`, `CrosswordEditorPage.vue`, маршруты Nuxt, 4 локали.
- Критерий: `lint`, `typecheck`, `store.test.ts` зелёные; на 375px создаётся и сохраняется кроссворд, работает «Пересобрать сетку» и AI.

### 4. Фронтенд: плеер кроссворда (`crossword-play`) и `PlayPage` [large]
- `widgets/crossword-play/` (`store.ts`, `store.test.ts`, `useCrosswordPlayTimer.ts`, `CrosswordGrid.vue`, `CrosswordClues.vue`, `CrosswordBoard.vue`, `CrosswordResult.vue`, `CrosswordPlay.vue`), подключение в `PlayPage.vue`.
- Критерий: `lint`, `typecheck`, `store.test.ts` зелёные; на 375px удобно вводятся буквы без зума, работает тап на пересечение, проверка слова на лету, блокировка угаданных букв и расчёт оценки.

---

## Risks & Edge Cases
1. **Миграция БД (высокий риск):** при откате кода сначала скрыть строки `crossword` через `deleted_at` + `is_public = false`.
2. **Объектный формат JSONB в сырых SQL-запросах:** обязательно обновить и `quizRepository.listByTeacher`, и `libraryRepository.list`.
3. **Несвязные слова и размер сетки на 375px:** островки с предупреждением + лимит `32×32` + горизонтальный скролл сетки при ширине > 8–9 клеток.
4. **Мобильная клавиатура и IME:** единый скрытый `<input>` (`font-size: 16px`), фокусировка синхронно в `@click`.
5. **Утечка ответов:** строгие Zod-схемы `.strict()` для `play` и миниатюр без поля `word`.
6. **Нормализация:** `ё` = `е` в русском, `ß` → `SS` в немецком, диакритика DE/FR сохраняется.

---

## Open Questions (требуют подтверждения до начала кода)

1. **Момент проверки и количество попыток на слово:**
   - *Рекомендуемый Вариант A:* у каждого слова **1 попытка** по кнопке **«Проверить слово»** (или `Enter`), когда заполнены все клетки. Верное слово фиксирует клетки (помогает в пересечениях); неверное фиксирует ответ для оценки, но не блокирует незафиксированные пересечения.
   - *Альтернатива B:* авто-проверка при вводе последней буквы с правом исправлять до победы — но без таблицы попыток в БД это обесценит школьную оценку.
2. **Поведение при `showAnswers: false` (учитель выключил показ ответов):**
   - Как в `quiz`/`truefalse`/`anagram` (`/check` возвращает 404, проверка один раз в конце) ИЛИ разрешить `/check` (`{ correct }`) даже при `showAnswers: false`?
3. **Несвязные слова в сетке:**
   - Допустимо ли размещать слово без пересечений отдельным «островком» в той же сетке с предупреждением в редакторе (рекомендуется), или жёстко требовать 100% связный кроссворд?
4. **Нормализация букв:**
   - Подтверждаем: в русском `ё = е`, в немецком `ß` → `SS` (2 клетки), диакритика (`ä/ö/ü`, `é/è/ç`) сохраняется?
5. **Набор символов в словах:**
   - Только буквы (`/^\p{L}+$/u`, без цифр и дефисов) или разрешить и цифры (например, `В2`)?
