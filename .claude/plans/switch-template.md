# Plan: Смена шаблона (Switch Template)

## Goal
Реализовать детерминированное переключение игрового шаблона «на лету» в плеере (для публичной библиотеки и учителя-владельца на `/play/:token`, с полным запретом для учащихся и отключением записи статистики ADR-0022) и создание копии задания в другом совместимом шаблоне из плеера и кабинета учителя.

## Архитектурные решения и ADR

### Нужен ли новый ADR?
**Да, рекомендуется оформить `docs/adr/0023-switch-activity-template.md`**, так как фича фиксирует 4 долгоживущих архитектурных решения:
1. Детерминированная серверная конвертация без ИИ (`packages/shared/template-switch`) на основе seeded PRNG (`quiz.id + updatedAt + targetType`), чтобы stateless-маршруты `GET`, `/check`, `/finish` строили идентичную целевую игру.
2. Опциональная авторизация (`makeOptionalAuth`) на публичных маршрутах `/api/play/:shareToken/*` исключительно для проверки владельца при переключении шаблона; не-владельцы получают `404`, а статистика ADR-0022 при переключении не обновляется.
3. Единая точка загрузки задания по `shareToken` (`findAnyByShareToken` — 1 индексный запрос вместо 13 последовательных, развитие ADR-0017 шаг 2).
4. Семантика «Сохранить как копию» (исходник не меняется, S3-картинки и строки `QuizImage` глубоко копируются, несовместимые настройки вроде оценки для `flippairs` сбрасываются).

### Миграции Prisma и зависимости
- **Prisma-миграции:** **не требуются** (нулевой риск). Все 13 типов хранятся в одной таблице `quizzes` (`type` + `questions` JSONB), новые колонки не нужны.
- **Новые npm-зависимости:** **не требуются**. Seeded PRNG (FNV-1a + Mulberry32) и Bounded LRU Cache пишутся в ~30 строк собственного кода.
- **Pinia `store.ts`:** **не требуется**. На фронтенде достаточно локального реактивного состояния в `PlayPage.vue` (текущий `activeTemplate`, `originalType`, `compatibleTemplates`, `switchGeneration`) и локального состояния диалога `SwitchTemplateDialog.vue`. Состояние переключения не должно переживать навигацию.

---

## 1. Архитектура конвертации (`packages/shared/template-switch/`)

Экспорт из `packages/shared/package.json`: `"./template-switch": "./template-switch/index.ts"`.

### 1.1. Почему конвертация выполняется только на сервере и детерминированно
1. **Защита правильных ответов:** клиент на `/play/:token` и `/library/play/:number` никогда не получает правильные ответы (`isCorrect`, `answers`, `blanks`, `words`, скрытые буквы). Конвертировать задание в другой шаблон способен только сервер, имеющий полный JSONB из БД.
2. **Stateless-согласованность `GET` / `check` / `finish`:** сервер не хранит игровые сессии. При переключении шаблона `GET` отдаёт сгенерированную игру (например, `quiz` с дистракторами, `crossword` со сгенерированной сеткой, `wordsearch` с сеткой и шумовыми буквами, `missingletters` со скрытыми буквами и вариантами), а последующие `POST .../check` и `POST .../finish` должны восстановить **в точности ту же** структуру (те же индексы вариантов ответа в `quiz`, тот же порядок слов в `crossword`, те же координаты в `wordsearch`, те же индексы пропусков в `missingletters`).
3. **Seeded PRNG:**
   - Входной ключ: `${activityId}:${updatedAtIso}:${targetType}`.
   - Хеш: 32-bit FNV-1a → неотрицательное целое `seed`.
   - PRNG: Mulberry32 (чистая функция без побочных эффектов).
   - Используется для: выбора дистракторов и перемешивания вариантов в `quiz`, передачи `seed` в `generateCrosswordLayout(items, seed)` и `generateWordSearchLayout(words, options, seed)`, выбора позиций пропусков в `missingletters`, чередования типов блоков в `combo`.
   - В `toPlay*Response` per-request перемешивание (`secureShuffle`) по-прежнему применяется там, где проверка не зависит от порядка отображения (`matching.terms`, `fillblanks.words`, `groupsort.items`, `flippairs.cards`, `anagram.letters`, `missingletters.choices`), и **не ломает** проверку.
4. **Гарантия валидности:** каждый конвертер завершается `targetInputSchema.safeParse(candidate)` (или `targetContentSchema.safeParse`). Если валидация не пройдена — конвертер возвращает `null`, и целевой шаблон **не** попадает в `compatibleTemplates`.

### 1.2. Промежуточная модель данных и общие правила
Вместо 156 парных функций `fromA_toB` используются:
- **Ядро `TermEntry` (вопрос/подсказка ↔ термин/ответ):**
  ```ts
  type TermEntry = {
    term: string              // ответ / слово / термин
    clue: string              // вопрос / определение / подсказка (может быть '')
    altTerms: string[]        // доп. допустимые ответы (из shortanswer)
    imageId: string | null    // картинка вопроса / карточки
  }
  ```
- **Специализированные прямые адаптеры** для структур, не сводимых к `TermEntry` (`groupsort ↔ quiz/shortanswer`, `fillblanks → quiz/shortanswer`, `truefalse ↔ combo`, `combo ↔ *`).

**Общие правила качества и нормализации:**
1. **Порог сохранности контента (`MIN_RETENTION_RATIO = 0.5`):**
   - Когда целевой тип имеет меньший лимит `MAX_TARGET` (например, `shortanswer` из 20 вопросов → `matching` до 10 пар), допустимо детерминированно взять первые `MAX_TARGET` валидных элементов.
   - Когда элементы отбрасываются из-за **структурной несовместимости** (слова с пробелами для `crossword`/`anagram`, вопросы с несколькими верными ответами в `quiz`, слишком длинные ответы), требуем:
     `validCount >= MIN_TARGET && validCount >= Math.ceil(Math.min(sourceCount, MAX_TARGET) * MIN_RETENTION_RATIO)`.
   - Это исключает деградацию вроде «из 15 вопросов викторины собрался кроссворд из 3 случайных слов».
2. **Нормализация слов (без искажения смысла):**
   - Пробелы по краям и множественные пробелы сворачиваются (`NFC`, `.trim()`).
   - Ответы/слова (`term`, `word`) **никогда не обрезаются** — если слово превышает лимит целевого типа, элемент отфильтровывается.
   - Вспомогательные подсказки (`hint` до 120 символов для `anagram` / `missingletters`) допускают аккуратное усечение до 120 code points с `…`, если `clue` длиннее 120 символов.
   - Дедупликация элементов выполняется ключом целевого типа (`matchingKey`, `anagramKey`, `crosswordKey`, `wordSearchKey`, `flipPairsKey`, `shortAnswerKey`).
3. **Картинки (`imageId`):**
   - Сохраняются при переходах между типами, поддерживающими картинки (`quiz`, `shortanswer`, `flippairs`, `missingletters (words)`, `rankorder`, `combo`), с дедупликацией `imageId` (одна картинка — один раз в задании).
   - При переходе в текстовый тип (`matching`, `anagram`, `crossword`, `wordsearch`, `groupsort`, `truefalse`, `fillblanks`) `imageId` отбрасывается; если исходный элемент держался только на картинке без текста (`quiz` option / `flippairs` card с `text === ''`), такой элемент пропускается.
4. **Сброс несовместимых настроек:**
   - Для целевого `flippairs` (и `rankorder`, если когда-либо появится): `showAnswers = false`, `gradingScale = null`, `customGradingScale = null`, `shuffleQuestions` не передаётся (ADR-0021).
   - Для типов без `shuffleQuestions` (`matching`, `fillblanks`, `groupsort`, `crossword`, `wordsearch`): `shuffleQuestions` отбрасывается.
   - `title`, `group`, `timer`, `introTheme` сохраняются всегда.

### 1.3. Полная матрица совместимости (все 13 типов)

Обозначения: **✓** — поддерживается при выполнении условий; **—** — не поддерживается (педагогически бессмысленно или структурно несовместимо).

| Источник \ Цель | `quiz` | `matching` | `truefalse` | `fillblanks` | `groupsort` | `anagram` | `flippairs` | `crossword` | `wordsearch` | `rankorder` | `shortanswer` | `missingletters` | `combo` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **`quiz`** | — | ✓ | — | ✓* | ✓* | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| **`matching`** | ✓ | — | — | — | — | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| **`truefalse`** | — | — | — | — | — | — | — | — | — | — | — | — | ✓** |
| **`fillblanks`** | ✓ | — | — | — | — | ✓ | ✓ | — | ✓ | — | ✓ | ✓ | ✓ |
| **`groupsort`** | ✓ | — | — | — | — | ✓ | ✓ | — | ✓ | — | ✓ | ✓ | ✓ |
| **`anagram`** | ✓* | ✓* | — | — | — | — | ✓ | ✓* | ✓ | — | ✓* | ✓ | ✓ |
| **`flippairs`** | — | — | — | — | — | ✓ | — | — | ✓ | — | — | ✓ | — |
| **`crossword`** | ✓ | ✓ | — | — | — | ✓ | ✓ | — | ✓ | — | ✓ | ✓ | ✓ |
| **`wordsearch`** | — | — | — | — | — | ✓ | ✓ | — | — | — | — | ✓ | — |
| **`rankorder`** | — | — | — | — | — | ✓ | ✓ | — | ✓ | — | — | ✓ | — |
| **`shortanswer`** | ✓ | ✓ | — | ✓* | — | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ |
| **`missingletters`** | ✓* | ✓* | — | — | — | ✓* | ✓* | ✓* | ✓* | — | ✓* | — | ✓* |
| **`combo`** | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |

*\* — при выполнении специфического структурного условия (описано ниже).*
*\*\* — см. правило для `combo` ниже и раздел «Открытые вопросы».*

#### Точные правила извлечения по каждому источнику
1. **`quiz` →**
   - В `TermEntry[]`: берутся вопросы с ровно 1 правильным вариантом (`selectCount === 1`), у которого непустой `text` (`term = correctOpt.text`, `clue = q.text`, `imageId = q.imageId`).
   - **→ `groupsort`** (прямое правило): если все вопросы одновыборочные с текстовыми вариантами, общее число уникальных правильных ответов (`groupSortKey`) в `2..4`, на каждый приходится `1..15` уникальных текстов вопросов (`≤100` симв.), всего `4..30` вопросов (типичный тест на классификацию, например «Части речи»).
   - **→ `fillblanks`** (прямое правило): если ≥ 2 (и ≥ 50%) одновыборочных вопросов содержат маркер пропуска (`_{2,}` или `…` ровно 1 раз в тексте вопроса), ответы уникальны по `fillBlankKey` (`≤60` симв.), объединение через `\n` укладывается в `MAX_FILL_BLANKS_TEXT_LENGTH = 3000`.
   - **→ `matching`, `shortanswer`, `anagram`, `crossword`, `wordsearch`, `missingletters (words)`, `flippairs`, `combo`**: через `TermEntry[]` (см. правила целевых конвертеров ниже).
2. **`matching` →**
   - В `TermEntry[]`: `term = pair.term`, `clue = pair.definition`, `imageId = null`.
   - **→ `quiz`, `shortanswer`, `anagram`, `crossword`, `wordsearch`, `missingletters (words)`, `flippairs`, `combo`**.
3. **`truefalse` →**
   - **Не** конвертируется в `quiz`: в таблице `quizzes` не хранится язык содержимого задания, поэтому нельзя честно сгенерировать подписи вариантов («Да/Нет» vs «True/False» vs «Richtig/Falsch» vs «Vrai/Faux»).
   - **→ `combo`**: каждый элемент становится `{ kind: 'truefalse', item }` (`2..20` блоков) — полезно для копирования в редактор `combo`, чтобы дописать блоки других типов (в `PlayPanel` однородный `combo` из одних `truefalse` скрыт — см. правило `combo` ниже).
4. **`fillblanks` →**
   - Из `{ segments, blanks }`: для каждого `i`-го пропуска извлекается контекст `clue = clip(segments[i] + ' ___ ' + segments[i+1], 200)` (обрезая до ближайших границ предложения/пробелов), `term = blanks[i]`, `imageId = null`.
   - **Не** конвертируется в `missingletters (text)`: `fillblanks` скрывает целые слова, а `missingletters` требует ≥ 1 видимой буквы в каждом затронутом слове (`missingLetters.ts:190-214`).
   - **→ `quiz`** (вопрос = фрагмент с `___`, правильный = `blanks[i]`, дистракторы = другие `blanks`), **`shortanswer`** (если `blanks[i]` — 1–2 слова), **`anagram`**, **`wordsearch`**, **`missingletters (words)`** (скрываются буквы внутри слов из `blanks`), **`flippairs`**, **`combo`**.
5. **`groupsort` →**
   - **→ `quiz`** (прямое правило, 100% без потерь): каждая карточка (`item`) становится вопросом (`text = item`), варианты = названия всех `2..4` групп (`GROUP_SORT_GROUP_NAME_MAX_LENGTH === OPTION_TEXT_MAX_LENGTH === 60`), правильный = своя группа.
   - **→ `shortanswer`** (прямое правило): `text = item`, `answers = [group.name]`, если все названия групп проходят `shortAnswerVariantSchema` (1–2 слова).
   - **→ `anagram`, `wordsearch`, `missingletters (words)`, `flippairs`**: через `TermEntry[]` с `term = item`, `clue = group.name` (подсказка = категория!).
   - **→ `combo`**: микс `quiz` + `anagram` / `shortanswer` блоков.
6. **`anagram` →**
   - В `TermEntry[]`: `term = item.word`, `clue = item.hint`, `imageId = null`.
   - **→ `wordsearch`, `missingletters (words)`, `flippairs`**: работают даже при пустом `hint`.
   - **→ `quiz`, `matching`, `crossword`, `shortanswer`, `combo`**: только если у достаточного числа элементов непустой `hint` (≥ порога сохранности).
7. **`flippairs` →**
   - Только карточки с непустым `text`: `term = card.text`, `clue = ''`, `imageId = card.imageId`.
   - **→ `anagram`, `wordsearch`, `missingletters (words)`** (с сохранением `imageId` в `missingletters`!).
   - Никаких Q&A-шаблонов (`quiz`, `matching`, `shortanswer`, `crossword`): у карточек нет вопросов/подсказок.
8. **`crossword` →**
   - В `TermEntry[]`: `term = w.word`, `clue = w.clue`, `imageId = null`. Слова уже `2..20` букв без пробелов и с подсказками!
   - **→ `quiz`, `matching`, `shortanswer`, `anagram`, `wordsearch`, `missingletters (words)`, `flippairs`, `combo`**.
9. **`wordsearch` →**
   - В `TermEntry[]`: `term = w.word`, `clue = ''`, `imageId = null`. Слова уже `3..12` букв.
   - **→ `anagram`, `missingletters (words)`, `flippairs`** (всегда валидно для любого `wordsearch` с ≥ 3 словами, кроме вырожденных слов из одной повторяющейся буквы для `anagram`).
10. **`rankorder` →**
    - **Ничего не конвертируется *в* `rankorder`**, так как ни один другой шаблон не задаёт осмысленную последовательность/хронологию.
    - **Из `rankorder` →**: `term = item.text`, `clue = ''`, `imageId = item.imageId` → **`flippairs`** (если `text.length ≤ 60`, сохраняет `imageId`), **`anagram`**, **`wordsearch`**, **`missingletters (words)`** (сохраняет `imageId`).
11. **`shortanswer` →**
    - В `TermEntry[]`: `term = q.answers[0]`, `altTerms = q.answers.slice(1)`, `clue = q.text`, `imageId = q.imageId`.
    - **→ `quiz`, `matching`, `anagram`, `crossword`, `wordsearch`, `missingletters (words)`, `flippairs`, `combo`**, а также **`fillblanks`** при наличии маркеров пропуска `___`/`…`.
12. **`missingletters` →**
    - Если `content.format === 'text'`: **нет совместимых шаблонов** (`[]`), т.к. это связный орфографический текст с внутрисловными пропусками букв.
    - Если `content.format === 'words'`: в `TermEntry[]` с `term = item.word`, `clue = item.hint`, `imageId = item.imageId`.
      - Без подсказок: **→ `anagram`, `wordsearch`, `flippairs`** (с сохранением `imageId`).
      - С непустыми подсказками: **→ `quiz`, `matching`, `crossword`, `shortanswer`, `combo`**.
13. **`combo` →**
    - **→ `truefalse`**: если извлечённых `truefalse`-блоков ≥ `MIN_TRUE_FALSE_ITEMS (2)` и проходит порог сохранности (или ≥ 2 уникальных `statement`).
    - **→ `quiz`**: `quiz`-блоки берутся как есть; `shortanswer` и `anagram` с непустым `hint` достраиваются в `quiz`-вопросы с дистракторами из пула ответов других блоков.
    - **→ `matching`, `shortanswer`, `anagram`, `crossword`, `wordsearch`, `missingletters (words)`, `flippairs`**: из всех `quiz` (1-correct), `shortanswer` и `anagram` блоков собирается `TermEntry[]`.

#### Точные правила целевых конвертеров (из `TermEntry[]` / прямых данных)
- **`→ quiz`:** нужны `1..50` записей с непустым `clue (≤200)` и `term (≤60)`, причём среди всех `term` должно быть минимум **2 уникальных** (`matchingKey`), чтобы собрать дистракторы. Для каждого вопроса: 1 правильный вариант (`term`) + до 3 случайных (по seeded PRNG) различных дистракторов из `term` других записей; порядок вариантов перемешивается seeded PRNG. `question.imageId` сохраняется (уникальные). Валидация `quizInputSchema`.
- **`→ matching`:** `2..10` записей с непустым `term (≤60)` и `clue (≤200)`, уникальные `matchingKey(term)` и уникальные `matchingKey(clue)`. Если валидных > 10 — берём первые 10. Валидация `matchingInputSchema`.
- **`→ shortanswer`:** `1..50` записей с непустым `clue (≤200)`, `term` проходит `shortAnswerVariantSchema` (≤60 симв., 1–2 слова по `tokenizeShortAnswer`). `answers = [term, ...altTerms]` (до 2 уникальных по `shortAnswerKey`). `imageId` сохраняется (уникальные). Валидация `shortAnswerInputSchema`.
- **`→ anagram`:** `2..20` записей, где `term` без пробелов, `[...NFC.toUpperCase()].length` в `2..20`, `new Set([...anagramKey(term)]).size >= 2`, уникальные `anagramKey(term)`. `hint = clip(clue, 120)`. Валидация `anagramInputSchema`.
- **`→ crossword`:** `3..15` записей с непустым `clue (≤200)`, `term` соответствует `/^\p{L}+$/u`, `splitCrosswordCells(term).length` в `2..20`, уникальные `crosswordKey(term)`. Запускаем `generateCrosswordLayout(draftItems, seed)`. Если `ok: false` — пробовать убрать непоместившиеся слова (`unplacedIndexes`), если оставшихся ≥ 3 и проходит порог сохранности (1 повторный вызов `generateCrosswordLayout`). Если всё ещё `ok: false` — возвращаем `null`! Валидация `crosswordInputSchema`.
- **`→ wordsearch`:** `3..12` записей, `term` соответствует `/^\p{L}+$/u`, `splitWordSearchCells(term).length` в `3..12`, уникальные `wordSearchKey(term)`. Запускаем `generateWordSearchLayout(words, { allowDiagonals: false }, seed)` (fallback: `{ allowDiagonals: true }` если не влезло). Валидация `wordSearchInputSchema`.
- **`→ missingletters (words)`:** `2..20` записей, `term` длиной `2..40`, содержащих ≥ 2 буквенных символа (`isLetterChar`). Детерминированно (seeded PRNG) скрываем 1 букву (для слов 2–5 букв) или 2 несмежные буквы (для ≥6 букв, отдавая приоритет гласным/середине слова), гарантируя ≥ 1 видимой буквы в каждом слове внутри строки и суммарно ≤ 50 пропусков. `answerMode: 'choices'`, дистракторы через существующий `suggestDistractors(hiddenChar, 2)` (если для какого-то редкого скрипта < 1 дистрактора — fallback `answerMode: 'keyboard'`). `hint = clip(clue, 120)`, `imageId` сохраняется (уникальные). Валидация `missingLettersInputSchema`.
- **`→ flippairs`:** `2..12` записей с `term (≤60)` и/или `imageId`; уникальные `imageId` и уникальные `flipPairsKey(term)` среди карточек без картинок. Настройки: `showAnswers: false`, `gradingScale: null`. Валидация `flipPairsInputSchema`.
- **`→ combo`:** `2..20` блоков (`quiz | truefalse | shortanswer | anagram`).
  - Для `mode: 'play'` («на лету»): формируем **разнородный** микс (минимум 2 разных `block.kind`, детерминированно чередуя `quiz`, `shortanswer`, `anagram` для подходящих записей); если получается только один `kind` (например, из `truefalse` или `quiz` с длинными многословными ответами) — в `PlayPanel` не предлагаем, чтобы не дублировать исходную игру.
  - Для `mode: 'copy'` («Сохранить как копию»): допускаем и однородный `combo` из `quiz`/`truefalse`/`shortanswer`/`anagram`, чтобы учитель мог сразу открыть `ComboEditor` и дописать блоки других типов. (См. открытый вопрос №2.)

---

## 2. Бэкенд-контракты (API и безопасность)

### 2.1. Схемы ответов (`packages/shared/schemas/`)
**Критическая находка при исследовании:** 10 из 13 `play*ResponseSchema` (`fillBlanks`, `groupSort`, `anagram`, `flipPairs`, `crossword`, `wordSearch`, `rankOrder`, `shortAnswer`, `missingLetters`, `combo`) имеют `.strict()` на внешнем объекте.
- Добавить в `packages/shared/schemas/playActivity.ts` (или отдельный `templateSwitch.ts`) общий фрагмент:
  ```ts
  export const playSwitchMetaShape = {
    originalType: activityKindSchema.optional(),
    compatibleTemplates: z.array(activityKindSchema).optional(),
  }
  ```
- Расширить все 13 `play*ResponseSchema` этими двумя опциональными полями, сохранив `.strict()` (утечка ответов по-прежнему заблокирована схемой).
- Добавить схемы новых API-контрактов в `packages/shared/schemas/templateSwitch.ts` (реэкспорт из `schemas/index.ts`):
  - `playTemplateQuerySchema = z.object({ template: activityKindSchema.optional() })`
  - `compatibleTemplatesResponseSchema = z.object({ compatibleTemplates: z.array(activityKindSchema) })`
  - `convertActivityInputSchema = z.strictObject({ targetType: activityKindSchema })`
  - `convertActivityResponseSchema = z.object({ quizId: quizIdSchema, type: activityKindSchema })`
  - `libraryTakeInputSchema = z.strictObject({ targetType: activityKindSchema.optional() })`

### 2.2. Единый загрузчик и переключение «на лету» (`apps/api/src/features/play/`)
1. **Единый запрос к БД:** добавить метод `findAnyByShareToken(token: string): Promise<RawPlayableActivity | null>` (например, в `features/play/infrastructure/playActivityRepository.ts` или в `quizRepository.ts`), делающий **1 индексный запрос** по `share_token` (`deletedAt: null`) и возвращающий: `id`, `teacherId`, `type`, `title`, `showAnswers`, `shuffleQuestions`, `gradingScale`, `customGradingScale`, `groupSlug`, `timerMode`, `timeLimitSeconds`, `introTheme`, `questions`, `updatedAt`.
   - Это заодно убирает до 13 последовательных запросов в `getPlayActivity` (ADR-0017 шаг 2) и бережёт `statement_timeout = 5000ms` (`apps/api/src/shared/infrastructure/prisma.ts`).
2. **Ограниченный in-memory кэш совместимости и конвертации:**
   - Маленький FIFO/LRU Map (до `MAX_CACHE_ENTRIES = 500`, без утечек памяти) с ключом `${id}:${updatedAt.toISOString()}` для `compatibleTemplates` и `${id}:${updatedAt.toISOString()}:${targetType}` для сконвертированного `ParsedActivity`.
   - Исключает повторный пересчёт сеток `crossword`/`wordsearch` между `GET`, `/check` и `/finish` (и при повторных кликах).
   - Полностью безопасен при одиночной реплике API (так же, как in-memory rate limiter); при промахе кэша детерминированный генератор даёт побитово тот же результат.
3. **Центральный use-case `resolvePlayableActivity`:**
   - Параметры: `{ shareToken, expectedType?: ActivityKind, requestedTemplate?: ActivityKind, allowSwitch: boolean, requesterTeacherId?: string }`.
   - **Порядок проверок безопасности:**
     1. Проверка формата `shareToken` → иначе `404`.
     2. Если `requestedTemplate` невалиден (проверяется в роутере через `activityKindSchema`) → `400`.
     3. Загрузка строки из БД → если `null`, `404`.
     4. Вычисление `canSwitch = allowSwitch || (requesterTeacherId !== undefined && requesterTeacherId === row.teacherId)`.
     5. Если `requestedTemplate !== undefined && !canSwitch` → **`404 playQuizNotFound()`** (учащийся или чужой учитель не может ни переключить, ни узнать список совместимых шаблонов).
     6. Если `expectedType !== undefined` (маршруты `check`/`finish`):
        - без `requestedTemplate`: `row.type !== expectedType` → `404`;
        - с `requestedTemplate`: `requestedTemplate !== expectedType` → `404`.
     7. Определение `effectiveType = requestedTemplate ?? row.type`, `isSwitched = effectiveType !== row.type`.
     8. Если `isSwitched`: `convertActivity(parsedSource, effectiveType, seed, { mode: 'play' })`. Если `null` → `404` (на `check`/`finish`) или `400/404` (на `GET` — лучше `404` для единообразия).
     9. Возврат `{ activity, originalType: row.type, isSwitched, canSwitch, compatibleTemplates: canSwitch ? computeCompatibleTemplates(...) : undefined }`.
4. **Маршруты `/api/play/:shareToken/*` (`playRoutes.ts`):**
   - Подключить `deps.optionalAuth` (`makeOptionalAuth(tokens.verifyAccessToken)` из `apps/api/src/shared/middleware/requireAuth.ts`) на `GET /:shareToken` и все `POST /:shareToken/*/check` и `POST /:shareToken/*/finish` (после `deps.limiters.*.middleware(byIp)`, чтобы неавторизованный флуд отсекался по IP до проверки JWT!).
   - Query-параметр `?template=<kind>` парсится и передаётся в use-cases вместе с `requesterTeacherId = c.get('optionalTeacherId')` и `allowSwitch: false`.
   - **Защита статистики ADR-0022 (тройной барьер):**
     1. Во всех 11 `finish*` use-cases: `if (deps.recordStats && !isSwitched && activity.id) { await deps.recordStats(...) }`.
     2. В `playRoutes.ts`: для ясности флаг `isSwitched` приходит строго из `resolvePlayableActivity`.
     3. В `statsRepository.ts` (уже есть): `record.matchesCurrentContent(current.type, current.questions)` дополнительно не даст записать статистику при несовпадении типа/контента.
5. **Маршруты `/api/library/play/:number/*` (`libraryPlayRoutes.ts`):**
   - Авторизация не нужна (`allowSwitch: true`), `recordStats` уже не передаётся.
   - Принимают query `?template=<kind>` на `GET /:number` и всех `POST /:number/*/(check|finish)`.
   - `GET /:number` всегда возвращает `originalType` и `compatibleTemplates` (публичная библиотека).

### 2.3. Сохранение копии в новом шаблоне (кабинет + библиотека)
1. **Общий хелпер копирования с картинками** (`apps/api/src/shared/application/createActivityCopy.ts` или в новой фиче `features/template-switch/`):
   - Вынести из `takeLibraryQuiz.ts` логику `remap*Images`, `copyImages` (с `COPY_CONCURRENCY = 4`), `discardCopies` (откат строк `QuizImage` и файлов S3 при ошибке) и диспетчера создания по 13 типам (`createQuiz`, `createMatching`, ..., `createCombo`).
   - Гарантия инварианта «1 файл S3 = 1 `QuizImage` = 1 задание»: при конвертации со сохранением картинок создаются новые UUID и копируются файлы в S3. Если `imageCopier === null` и в целевом payload есть картинки → `503 imageStorageUnavailable()`.
2. **Новые маршруты в `/api/quizzes` (`apps/api/src/features/quizzes/presentation/quizRoutes.ts`):**
   - Все под `requireAuth` и существующими `teacherActivityLimiters`!
   - **`GET /api/quizzes/:id/compatible-templates`** (`readLimit`):
     - Загружает задание любого типа по `{ id, teacherId, deletedAt: null }` (чужое/удалённое/невалидный UUID → `404`).
     - Вычисляет `getCompatibleTemplates(parsed, { mode: 'copy' })`.
     - Ответ `200`: `{ compatibleTemplates: ActivityKind[] }`.
     - **Почему отдельный эндпоинт, а не поле в `GET /api/quizzes`:** `listByTeacher` намеренно не читает JSONB `questions` (до 160 КБ × 100 заданий = 16 МБ) и не должен тратить CPU на проверку раскладок кроссворда/филворда для всех 100 карточек при каждом открытии кабинета.
   - **`POST /api/quizzes/:id/convert`** (`writeLimit`, `createLimit`):
     - Тело: `{ targetType: ActivityKind }` (`convertActivityInputSchema`).
     - Проверяет владельца (`404`), лимит `MAX_ACTIVITIES_PER_TEACHER = 100` (`409`), возможность конвертации (`400` если несовместимо или `targetType === row.type`).
     - Конвертирует контент с детерминированным seed, копирует сохранённые `imageId` через `imageCopier`, создаёт новое задание через диспетчер нужного типа (с `isPublic: false` — см. открытый вопрос №1) и привязывает его к `row.folderId` (если у исходника была папка, через `setFolderOwned`).
     - Ответ `201`: `{ quizId, type }`.
3. **Расширение `POST /api/library/:number/take` (`libraryRoutes.ts` + `takeLibraryQuiz.ts`):**
   - Сохранить 100% обратную совместимость с пустым телом! Если `Content-Type: application/json` и тело непустое — парсить `libraryTakeInputSchema` (`{ targetType?: ActivityKind }`).
   - Лимитеры те же: `takePerIp` + `requireAuth` + `takePerTeacher`.
   - Если `targetType` не задан или равен `row.type` → текущее прямое копирование.
   - Если `targetType !== row.type` → конвертация (`400` при несовместимости), глубокое копирование картинок, создание непубличной копии (`isPublic: false`, ADR-0005), проверка `MAX_ACTIVITIES_PER_TEACHER` (`409`).
   - Ответ `201`: `{ quizId, type: targetType }`.

### 2.4. Защита от атак и DoS
- **Неавторизованное переключение на `/play/:token`:** блокируется в `resolvePlayableActivity` до проверки совместимости, ответ всегда `404`.
- **Подбор чужого `id` на `/api/quizzes/:id/compatible-templates` и `/convert`:** `findOwnedAny` фильтрует по `teacherId` и `deletedAt: null`, чужой/несуществующий/невалидный UUID → одинаковый `404`.
- **CPU-нагрузка от `crossword` / `wordsearch`:**
  - Перед запуском генераторов отсеиваются невалидные слова (regex `/^\p{L}+$/u`, длины, дубли) — если слов меньше `MIN_*`, генераторы вообще не вызываются.
  - Входы ограничены константами (`MAX_CROSSWORD_WORDS = 15`, `MAX_WORD_SEARCH_WORDS = 12`, `GENERATION_ATTEMPTS = 16`).
  - Внутренний LRU-кэш по `(id, updatedAt)` предотвращает повторные расчёты при спаме `GET /api/library/play/:number`.
  - Публичные маршруты закрыты существующими `PLAY_LIMITS` (`get: 120/min`, `check: 600/min`, `finish: 120/min`), а копирование — `LIBRARY_LIMITS.take` и `teacherActivityLimiters.create`.
- **Персональные данные:** новые поля ПДн не вводятся, данные учащихся по-прежнему не хранятся.

---

## 3. Фронтенд (FSD-слои, UX, Mobile-First, i18n)

### 3.1. Изменения по слоям FSD (строго сверху вниз, через `index.ts`)
1. **`src/shared/lib/playSource.ts` (слой `shared`):**
   - Расширить `PlaySource`:
     ```ts
     export type PlayAuthorize = <T>(request: (accessToken: string) => Promise<T>) => Promise<T>
     export type PlaySource =
       | { kind: 'share'; token: string; template?: ActivityKind; authorize?: PlayAuthorize }
       | { kind: 'library'; number: number; template?: ActivityKind }
     ```
   - Добавить `playQuery(source: PlaySource): string` (`''` или `?template=${encodeURIComponent(source.template)}`).
   - Добавить `playRequest<T>(source: PlaySource, suffix: string, schema: ResponseSchema<T>, options?: ...): Promise<T>`:
     - Формирует путь `${playApiPath(source)}${suffix}${playQuery(source)}`.
     - Если у `share`-источника передан `authorize` — выполняет запрос через `source.authorize((token) => apiRequest(..., { ...options, accessToken: token }))`.
     - Иначе вызывает `apiRequest(...)` без токена.
   - **Почему это важно для FSD:** `shared` и `entities/*` никогда не импортируют `features/auth`; `authorizedRequest` передаётся сверху из `PlayPage.vue` (слой `pages`).
2. **`src/entities/*/*PlayApi.ts` (слой `entities`, 12 файлов):**
   - `playApi.ts`, `matchingPlayApi.ts`, `trueFalsePlayApi.ts`, `fillBlanksPlayApi.ts`, `groupSortPlayApi.ts`, `anagramPlayApi.ts`, `crosswordPlayApi.ts`, `wordSearchPlayApi.ts`, `rankOrderPlayApi.ts`, `shortAnswerPlayApi.ts`, `missingLettersPlayApi.ts`, `comboPlayApi.ts` — заменить `apiRequest(`${playApiPath(source)}...`)` на `playRequest(source, '...', ...)`.
   - `playApi.get(source)` тоже использует `playRequest(source, '', playActivityResponseSchema, { method: 'GET' })`.
   - Все 13 игровых виджетов (`QuizPlay`, `MatchingPlay`, ..., `ComboPlay`) автоматически начинают поддерживать переключённые шаблоны (включая `check`, `finish`, «Пройти ещё раз» и авто-рефреш 15-минутного JWT владельца) **без правок логики самих игр**!
3. **`src/entities/quiz/quizApi.ts` и `src/entities/library/libraryApi.ts` (слой `entities`):**
   - `quizApi.getCompatibleTemplates(id, accessToken)` → `GET /quizzes/:id/compatible-templates`.
   - `quizApi.convert(id, targetType, accessToken)` → `POST /quizzes/:id/convert` (таймаут `60_000` мс из-за возможного копирования картинок, как в `libraryApi.take`).
   - `libraryApi.take(number, accessToken, targetType?)` → `POST /library/:number/take` с телом `{ targetType }` если передан.
4. **`src/features/switch-template/` (новый слайс, слой `features`):**
   - `SwitchTemplateDialog.vue` — диалог выбора совместимого шаблона для кабинета учителя (использует `AppDialog`, `AppSkeleton`, `ActivityTypeIcon`, `quizApi.getCompatibleTemplates`, `quizApi.convert`, `authorizedRequest`).
   - `index.ts` — публичный экспорт `SwitchTemplateDialog`.
5. **`src/pages/PlayPage.vue` (слой `pages`):**
   - При загрузке `/play/:token`: сначала `await restoreSession()` (для учащихся без `nataskium-signed-in` — 0 сетевых запросов, 0 мс задержки). Если `auth.isAuthenticated`, делает `playApi.get` с `authorize: authorizedRequest` (при `401` после неудачного refresh — fallback на анонимный `playApi.get` без токена, чтобы страница никогда не падала).
   - Хранит локальные `ref`: `originalType`, `activeTemplate`, `compatibleTemplates`, `switchGeneration`, `isSwitchingTemplate`, `switchError`.
   - `effectiveSource = computed<PlaySource | null>(...)`: если `activeTemplate !== originalType`, добавляет `template: activeTemplate` (и `authorize: authorizedRequest` для `kind: 'share'`).
   - При событии `@switch-template="onSwitchTemplate(kind)"` из `PlayPanel`:
     - Загружает игру с новым `effectiveSource` (защита от гонок через `loadSeq`).
     - Обновляет `view`, `activeTemplate`, инкрементирует `switchGeneration`.
     - `<IntroPlayer :key="`${view.kind}:${switchGeneration}`">` полностью сбрасывает попытку, таймер и правила на новый шаблон и показывает стартовый экран новой игры (при необходимости мягко прокручивает к началу плеера).
     - В URL `?template=` не пишется (каноническая ссылка для «Поделиться с учащимися» всегда остаётся оригинальной!).
6. **`src/widgets/play-panel/PlayPanel.vue` (слой `widgets`):**
   - Новые пропсы: `originalType`, `activeTemplate`, `compatibleTemplates`, `isSwitchingTemplate`, `switchError`; emit `switchTemplate`.
   - Блок «Сменить шаблон» (`<fieldset class="play-panel__templates">`) рендерится **только** при `compatibleTemplates.length > 0` (для учащихся на `/play/:token` отсутствует в DOM).
   - **Mobile-first (375px):** компактные радио-карточки/плитки (высота ≥ 44px, `<ActivityTypeIcon :type="kind" />` + `t(\`gameTypes.${kind}.name\`)`, перенос flex-wrap в стиле существующего блока `.play-panel__styles`). Исходный шаблон помечен бейджем «Оригинал».
   - Когда `activeTemplate !== originalType`:
     - Показывается короткая плашка-индикатор («Показан шаблон «…» — исходное задание не изменено») и кнопка «Вернуться к оригиналу».
     - В блоке кнопок действий:
       - Владелец (`ownedActivity !== null`): добавляется кнопка **«Сохранить как копию»** (`quizApi.convert(ownedActivity.id, activeTemplate, token)` → переход в редактор нового типа через `editActivityPath`).
       - Библиотека (авторизованный не-владелец): кнопка «Скопировать и редактировать» вызывает `libraryApi.take(number, token, activeTemplate)` и подписывается **«Сохранить как копию»**.
       - Библиотека (гость): кнопка **«Сохранить как копию»** открывает существующий `AppDialog` входа (`isLoginOpen = true`).
7. **`src/widgets/my-activities/` (слой `widgets`):**
   - `components/ActivityMenu.vue`: добавить пункт «Сменить шаблон» (`emit('switchTemplate')`) между «Редактировать» и «Переместить в папку».
   - `MyActivities.vue`: пробросить `@switch-template="emit('switchTemplate', activity)"`.
   - `ManageActivities.vue`: подключить `<SwitchTemplateDialog>` из `@/features/switch-template`. После успешного `convert` — инвалидировать кэш `useMyActivitiesStore` (или перезагрузить список) и перейти в `editActivityPath(created.type, created.quizId)`.

### 3.2. Локализация (`ru`, `en`, `de`, `fr`)
- Использовать существующие названия игр `gameTypes.<kind>.name` (в т.ч. в `en.ts` уже закреплено `Memory match` для `flippairs`).
- В `ru.ts` соблюдать терминологию: **«учащийся»** (не «ученик»), **«страница задания»**.
- Добавить ключи во все 4 файла (`ru.ts`, `en.ts`, `de.ts`, `fr.ts`):
  - `playPanel.switchTemplate` («Сменить шаблон»), `playPanel.originalBadge` («Оригинал»), `playPanel.switchedNotice` («Показан шаблон «{template}». Исходное задание не изменено.»), `playPanel.backToOriginal` («Вернуться к оригиналу»), `playPanel.saveAsCopy` («Сохранить как копию»), `playPanel.savingCopy` («Сохраняем копию…»), `playPanel.switchError` («Не получилось переключить шаблон. Попробуйте ещё раз.»), `playPanel.copyStorageError` («Не получилось скопировать картинки…»).
  - `teacher.activities.switchTemplate` («Сменить шаблон»), `teacher.switchTemplateDialog.*` (заголовок, описание «Будет создана отдельная копия — исходное задание останется без изменений», пустое состояние «Для этого задания нет других совместимых шаблонов», ошибки `limit`, `storage`, `failed`, `noGradeNote`).
- **Локальная среда:** после правки `apps/web/src/shared/i18n/locales/*.ts` выполнить `docker restart nataskium-web-1` (HMR локали не подхватывает).

---

## Files to Create
- `docs/adr/0023-switch-activity-template.md` — ADR архитектурного решения.
- `packages/shared/template-switch/index.ts` — публичный API модуля.
- `packages/shared/template-switch/seed.ts` — детерминированный хеш FNV-1a + PRNG Mulberry32 + seeded shuffle.
- `packages/shared/template-switch/types.ts` — `ParsedActivity`, `TermEntry`, `ConvertMode`, `ConvertResult`.
- `packages/shared/template-switch/extractors.ts` — извлечение `TermEntry[]` и прямых структур из всех 13 типов.
- `packages/shared/template-switch/builders.ts` — построение и Zod-валидация целевых структур (`quiz`, `matching`, `fillblanks`, `groupsort`, `anagram`, `flippairs`, `crossword`, `wordsearch`, `shortanswer`, `missingletters`, `combo`, `truefalse`).
- `packages/shared/template-switch/convert.ts` — `getCompatibleTemplates` и `convertActivity` (матрица 13×13 + порог сохранности + настройки).
- `packages/shared/template-switch/convert.test.ts` — unit-тесты матрицы, детерминизма, граничных случаев и Zod-валидности.
- `packages/shared/schemas/templateSwitch.ts` — Zod-схемы `playSwitchMetaShape`, query/input/response для switch/convert/take.
- `apps/api/src/shared/application/activityParser.ts` — парсинг сырой строки `quizzes` любого из 13 типов в `ParsedActivity`.
- `apps/api/src/shared/application/createActivityCopy.ts` — общий диспетчер создания копии любого из 13 типов с глубоким копированием S3-картинок и откатом.
- `apps/api/src/features/play/infrastructure/playActivityRepository.ts` — `findAnyByShareToken` (1 запрос к БД вместо 13).
- `apps/api/src/features/play/application/resolvePlayableActivity.ts` — единое разрешение задания с проверкой владельца, кэшем конвертации и флагом `isSwitched`.
- `apps/api/src/features/play/application/switchCache.ts` — ограниченный LRU-кэш результатов конвертации/совместимости.
- `apps/api/src/features/quizzes/application/getCompatibleTemplates.ts` — use-case `GET /api/quizzes/:id/compatible-templates`.
- `apps/api/src/features/quizzes/application/convertQuiz.ts` — use-case `POST /api/quizzes/:id/convert`.
- `apps/web/src/features/switch-template/SwitchTemplateDialog.vue` — диалог смены шаблона в кабинете учителя.
- `apps/web/src/features/switch-template/index.ts` — публичный экспорт фичи.

## Files to Modify
- `docs/adr/README.md` — добавить строку `0023`.
- `packages/shared/package.json` — экспорт `./template-switch`.
- `packages/shared/schemas/index.ts` — реэкспорт `templateSwitch.ts`.
- `packages/shared/schemas/{quizResponses,matching,trueFalse,fillBlanks,groupSort,anagram,flipPairs,crossword,wordSearch,rankOrder,shortAnswer,missingLetters,combo}.ts` — добавить `...playSwitchMetaShape` в `play*ResponseSchema`.
- `apps/api/src/features/play/{types,index}.ts` — типы `RawPlayableActivity`, `PlayRequestContext`, экспорты.
- `apps/api/src/features/play/application/getPlayActivity.ts` и все `check*.ts` / `finish*.ts` — переход на `resolvePlayableActivity` + пропуск `recordStats` при `isSwitched`.
- `apps/api/src/features/play/presentation/playRoutes.ts` — `optionalAuth`, `?template=`, передача контекста.
- `apps/api/src/features/library/presentation/libraryPlayRoutes.ts` — `?template=`, `allowSwitch: true`.
- `apps/api/src/features/library/presentation/libraryRoutes.ts` и `application/takeLibraryQuiz.ts` — опциональное тело `{ targetType }` через общий `createActivityCopy`.
- `apps/api/src/features/quizzes/{infrastructure/quizRepository,types,presentation/quizRoutes,index}.ts` — `findOwnedAny`, маршруты `GET /:id/compatible-templates` и `POST /:id/convert`.
- `apps/api/src/app.ts` — связывание use-cases, `optionalAuth` для `playRouter`, `createActivityCopy`.
- `apps/web/src/shared/lib/{playSource,index}.ts` — `PlaySource`, `playQuery`, `playRequest`.
- `apps/web/src/entities/{quiz,matching,true-false,fill-blanks,group-sort,anagram,crossword,word-search,rank-order,short-answer,missing-letters,combo}/*PlayApi.ts` — переход на `playRequest`.
- `apps/web/src/entities/quiz/quizApi.ts` и `apps/web/src/entities/library/libraryApi.ts` — новые методы API.
- `apps/web/src/pages/PlayPage.vue` — `restoreSession()`, опциональный auth, локальный state переключения, `:key` на `IntroPlayer`.
- `apps/web/src/widgets/play-panel/PlayPanel.vue` — блок «Сменить шаблон», индикатор, «Вернуться к оригиналу», «Сохранить как копию».
- `apps/web/src/widgets/my-activities/{components/ActivityMenu,MyActivities,ManageActivities}.vue` — пункт меню и диалог смены шаблона.
- `apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts` — переводы.

---

## 4. Пошаговый план реализации

### Шаг 1. Модуль конвертации и схемы в `packages/shared` [large]
- Создать `packages/shared/template-switch/` (`seed.ts`, `types.ts`, `extractors.ts`, `builders.ts`, `convert.ts`, `index.ts`) и прописать экспорт в `packages/shared/package.json`.
- Создать `packages/shared/schemas/templateSwitch.ts`, обновить `play*ResponseSchema` всех 13 типов (`...playSwitchMetaShape`) и `schemas/index.ts`.
- Написать `packages/shared/template-switch/convert.test.ts` (матрица 13×13, детерминизм, порог сохранности, нормализация Unicode/ё/ß, картинки, сброс настроек `flippairs`).
- **Критерий проверки:** `npm run typecheck -w @nataskium/shared` и `npm run test -w @nataskium/shared` зелёные; каждый результат конвертации проходит целевую Zod-схему.

### Шаг 2. Бэкенд: единая загрузка и переключение «на лету» в `play` и `library/play` [large]
- Добавить `activityParser.ts`, `playActivityRepository.ts`, `switchCache.ts`, `resolvePlayableActivity.ts`.
- Обновить `getPlayActivity.ts`, все `check*.ts` и `finish*.ts` (отключать `recordStats` при `isSwitched === true`).
- Подключить `optionalAuth` и `?template=` в `playRoutes.ts`; `?template=` (`allowSwitch: true`) в `libraryPlayRoutes.ts`; обновить `app.ts`.
- Тесты: библиотека (`GET`/`check`/`finish` с `?template=`), владелец на `/api/play/:token` (переключает, `quiz_stats` не меняется), гость и чужой учитель на `/api/play/:token` (нет `compatibleTemplates`, `?template=` → `404`).
- **Критерий проверки:** `npm run typecheck -w @nataskium/api`, unit и интеграционные тесты `play`/`library`/`stats` зелёные.

### Шаг 3. Бэкенд: «Сохранить как копию» (кабинет и библиотека) [medium]
- Вынести общий `createActivityCopy.ts` (переиспользовать в `takeLibraryQuiz.ts` и `convertQuiz.ts`).
- Добавить `findOwnedAny`, `getCompatibleTemplates.ts`, `convertQuiz.ts`, маршруты `GET /:id/compatible-templates` и `POST /:id/convert` в `quizRoutes.ts`.
- Расширить `POST /api/library/:number/take` опциональным `{ targetType }` (сохранив работу без тела).
- Тесты: изоляция владельца (`404`), `409` при лимите 100, глубокое копирование картинок с откатом при сбое S3, сохранение `folderId`, `isPublic: false` для библиотечной копии, сброс `showAnswers`/`gradingScale` для `flippairs`.
- **Критерий проверки:** `npm run typecheck -w @nataskium/api`, unit и интеграционные тесты зелёные.

### Шаг 4. Фронтенд: `PlaySource`, `playRequest` и все `*PlayApi` [small]
- Расширить `playSource.ts` (`PlaySource`, `playQuery`, `playRequest`), перевести 12 `*PlayApi.ts` на `playRequest`.
- Добавить методы в `quizApi.ts` и `libraryApi.ts`.
- **Критерий проверки:** `npm run typecheck -w @nataskium/web` и `npm run lint -w @nataskium/web` (FSD `no-restricted-imports`) проходят чисто.

### Шаг 5. Фронтенд: переключение «на лету» и «Сохранить как копию» в `PlayPage` + `PlayPanel` [medium]
- Обновить `PlayPage.vue` (`restoreSession()`, опциональный auth с fallback, локальный state переключения, `:key` на `IntroPlayer`).
- Обновить `PlayPanel.vue`: секция «Сменить шаблон» (mobile-first 375px), индикатор + «Вернуться к оригиналу», кнопка «Сохранить как копию».
- Добавить переводы в `ru.ts`, `en.ts`, `de.ts`, `fr.ts` и перезапустить `nataskium-web-1`.
- **Критерий проверки:** визуальная проверка в браузере (375px + desktop): библиотека переключается и копируется; `/play/:token` показывает переключатель только владельцу, в инкогнито его нет в DOM; «Поделиться» всегда копирует оригинальную ссылку.

### Шаг 6. Фронтенд: «Сменить шаблон» в кабинете учителя [medium]
- Создать `features/switch-template/SwitchTemplateDialog.vue` и `index.ts` (mobile-first 375px).
- Интегрировать пункт «Сменить шаблон» в `ActivityMenu.vue` → `MyActivities.vue` → `ManageActivities.vue`.
- После конвертации обновлять кэш `useMyActivitiesStore` и открывать редактор копии.
- **Критерий проверки:** `lint`, `typecheck`, визуальная проверка в браузере (375px + desktop) в плитках и списке, пустое состояние и обработка `409`.

### Шаг 7. Документация (ADR-0023) и финальная верификация [small]
- Записать `docs/adr/0023-switch-activity-template.md` и обновить `docs/adr/README.md`.
- По сигналу пользователя запустить `tester` и `code-reviewer`.

---

## 5. Risks, Edge Cases & Open Questions

### Risks & Edge Cases
1. **Истечение 15-минутного JWT во время предпросмотра владельца на `/play/:token`:** решается инъекцией `authorize: authorizedRequest` в `PlaySource` (авто-refresh при 401). Если сессия полностью истекла — понятное сообщение с предложением войти или вернуться к оригиналу.
2. **Конфликт версий (`409`):** при правке оригинала в другой вкладке `updatedAt` меняется, `check`/`finish` вернут `409`, плеер предложит начать заново.
3. **Усечение элементов при конвертации в шаблон с меньшим `MAX_*`** (например, `quiz` из 25 вопросов → `matching` до 10 пар): честно информировать учителя в `SwitchTemplateDialog`, если часть элементов не вошла.
4. **Кроссворд из непересекающихся слов:** `generateCrosswordLayout` вернёт `ok: false`, и `crossword` не попадёт в `compatibleTemplates` (без 500).
5. **`.strict()` в `play*ResponseSchema`:** пропуск `...playSwitchMetaShape` хотя бы в одной из 13 схем вызовет `NETWORK_ERROR_STATUS` на фронтенде — обязательно закрыть контрактным тестом по всем `ACTIVITY_KINDS`.
6. **Изменения в `packages/shared`:** влияют на `apps/api` и `apps/web` — все потребители перечислены выше и проверяются `typecheck` по обоим workspace.
7. **In-memory кэш и rate limiter:** рассчитаны на 1 реплику `api`, при промахе кэша детерминированный расчёт даёт идентичный результат.

### Open Questions (уточнить у пользователя до старта кода)
1. **Публичность копии из *своего* задания (`POST /api/quizzes/:id/convert`):** для библиотеки однозначно `isPublic: false` (ADR-0005). Для конвертации своего задания — ставить `isPublic: false` (чтобы не публиковать недоредактированные дубли) или `isPublic: true` (ADR-0002)? *Рекомендация: `isPublic: false`.*
2. **Порог сохранности (`MIN_RETENTION_RATIO`):** оставить **≥ 50%** (с подсказкой при копировании, если часть элементов отфильтрована) или строго **100%** (с допуском только усечения по `MAX_TARGET`)? *Рекомендация: ≥ 50%.*
3. **Однородный `combo` в кабинете:** в `PlayPanel` («на лету») предлагать `combo` только при миксе ≥ 2 типов блоков, а в кабинете («Сохранить как копию») — разрешать ли конвертировать `quiz`/`truefalse`/`shortanswer`/`anagram` в `combo`, чтобы дописать другие типы в редакторе? *Рекомендация: да, для `mode: 'copy'`.*
4. **Конвертация `groupsort` / `matching` → `truefalse` через тире (`«Яблоко — Фрукты»`):** оставлять `→ truefalse` только из `combo` (максимальная чистота формулировок на 4 языках) или добавить генерацию из `groupsort`? *Рекомендация: отложить на v2.*
