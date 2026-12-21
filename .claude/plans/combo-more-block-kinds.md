# Plan: combo — блоки `missingletters` и `rankorder`

> Составлен агентом `planner`. Часть файлов (редакторы, плееры, i18n, AI, миграции) не читалась — пункты «проверить» нужно сверить по коду.

## Goal
Добавить в `COMBO_BLOCK_KINDS` типы `missingletters` (блок = одно слово) и `rankorder` (блок = одна цепочка карточек). Оба участвуют в общей оценке combo по проценту. Ответы не уходят клиенту до серверной проверки.

## Ключевые решения

### Модель блоков (`packages/shared/schemas/combo.ts`)
- `missingletters`: `{ kind, answerMode: 'keyboard'|'choices', item: MissingLettersWordItem }`. Формат `text` в combo не поддерживается (не «одно слово»).
  - В `missingLetters.ts` `validateGapsAgainstText` не экспортируется — вынести готовую схему одного слова с `answerMode` (superRefine по пропускам, distractors только в choices, минимум одна видимая буква). Правила не дублировать; изменение затрагивает standalone-тип, покрыть существующими тестами.
- `rankorder`: `{ kind, content: RankOrderContent }`. Схема `rankOrderContentSchema` уже есть (prompt, startLabel, endLabel, items 3..10, без дублей).
- `comboBlocksSchema.superRefine` («Duplicate image») расширить: `missingletters.item.imageId`, `rankorder.content.items[].imageId`.
- `assertNever` в TS покажет все забытые `switch`.

### Вес блока
Вес = число элементов, один элемент = `QUESTION_POINTS`. Блок отдаёт `points: number[]`, массивы склеиваются и идут в `summarizeQuiz`.

| Блок | Элементов |
|---|---|
| quiz, truefalse, shortanswer, anagram | 1 |
| missingletters | число пропусков слова (1..5) |
| rankorder | число карточек N (3..10) |
| matching / fillblanks (шаг 2) | число пар / пропусков |

Rankorder: элемент = карточка на верной позиции (`rankOrderKey(submitted[i]) === rankOrderKey(items[i].text)`), как `correctPositions` в `checkRankOrder`. Минус: один сдвиг обнуляет почти всё; альтернатива — LIS (мягче, но расходится с подсветкой).

Рефакторинг: в `finishCombo.ts` `evaluateBlock` вернуть `points: number[]`, вынести в `blockEvaluators.ts`. `itemCorrect` для `recordStats` — по блокам (верен, если все элементы верны); проверить контракт `PlayStatsRecorder`.

### Рассинхрон со старым планом
В `combo-activity.md` rankorder был безоценочным, в standalone — `showAnswers: false`, `gradingScale: null`. В combo он оцениваемый:
- `checkCombo` для rankorder только при `showAnswers: true` (иначе 404), иначе безлимитные `check` позволят подобрать порядок.
- Новый ADR (вес по элементам, rankorder graded в combo); старый план пометить как заменённый в этой части.
- Хелпер «есть ли оцениваемые блоки» (shared/web, `ActivitySettings`) должен считать rankorder и missingletters оцениваемыми.

### Play-контракты (strictObject, без утечек)
- Play `missingletters`: `{kind, answerMode, segments, hint, imageUrl, choices?}` — без скрытых букв, `imageId`, `gaps`, distractors.
- Play `rankorder`: `{kind, prompt, startLabel, endLabel, items:[{text, imageUrl}]}`, серверное перемешивание, результат ≠ правильному порядку.
- Answer: `missingletters` → `{answers: (string|null)[]}`; `rankorder` → `{order: string[]}` (как `checkRankOrder`, иначе `playInvalid`).
- Check: `missingletters` → `{results, correctAnswers}`, `rankorder` → `{correctPositions}` — только при `showAnswers: true`.
- Review: `missingletters` → `{results, correctAnswers}`, `rankorder` → `{correctPositions, correctOrder}` — только при `showAnswers: true`.
- `null` = 0 очков, вес сохраняется. Неверная длина `answers` → `playInvalid`. Лимиты длины в схемах.

### Картинки
- `collectComboImageIds` (comboImages.ts) и `remapImages.combo` (`copyActivityImages.ts`) — добавить обе ветки, иначе `takeLibraryQuiz` оставит чужие `imageId`.
- Репозиторий combo (`imageUrl`) — проверить для новых блоков.
- Тесты на каждый тип: создание, редактирование, копирование из библиотеки, отсутствие `imageId` в play.

### Размеры и БД
- Лимит `MAX_COMBO_BODY_SIZE_BYTES = 320 КБ` не меняется.
- Миграция, вероятно, не нужна (JSONB), но **сначала проверить** `quizzes_combo_blocks_check`: если CHECK перечисляет kinds — нужна миграция (high risk, прогон на `db-test`).

## Files to Modify
- shared: `schemas/missingLetters.ts`, `schemas/combo.ts`, `schemas/ai.ts` (при необходимости), template-switch (проверить).
- api: `features/play/application/{finishCombo,checkCombo,getPlayActivity}.ts` → `blockEvaluators.ts` / `blockProjectors.ts`; `features/combo/application/comboImages.ts`; `features/combo/infrastructure/comboRepository.ts`; `shared/application/copyActivityImages.ts`; `shared/application/activityThumbnail.ts` (ветка combo: `firstText` падает на `first.item.hint`); `features/ai/application/{buildComboPrompt,parseComboOutput}.ts`; `takeLibraryQuiz.ts` (вероятно без правок).
- web: `features/activity-block-editors` (+2), `features/activity-block-players` (+2), `widgets/combo-editor` (registry, `BlockPickerSheet`), `widgets/combo-play` (registry, `ComboResult`), `activity-settings`, `shared/i18n/locales/{ru,en,de,fr}.ts`, `editorCheatSheet`, описание combo в `gameTypes`.

## Files to Create
- `blockEvaluators.ts`, `blockProjectors.ts` (apps/api play/application), тесты рядом.
- `docs/adr/00NN-combo-block-weights.md`.
- Компоненты редактора и плеера для двух типов.

## Steps
1. Shared-схемы (medium): экспорт схемы слова, расширение `combo.ts`, superRefine по картинкам.
2. Evaluators/projectors (medium): рефакторинг, `points: number[]`; существующие тесты 4 типов зелёные.
3. Check и finish (medium): оба типа, `playInvalid`, перемешивание rankorder, `showAnswers=false` → check 404.
4. Картинки/копирование/превью (small–medium).
5. AI (medium): для missingletters LLM отдаёт слово и скрываемые буквы, gaps детерминированно; для rankorder — карточки в верном порядке, перемешивание на сервере; без картинок.
6. Фронт: редакторы (large), индикатор «вес блока».
7. Фронт: плееры (large), `ComboResult`.
8. i18n + шпаргалки + gameTypes (small).
9. Тесты — только по сигналу пользователя; `db-test` общий, не параллелить.
10. ADR + пометка в старом плане.

## Risks
- Prisma-миграция — если CHECK перечисляют kinds.
- Утечка ответов: strictObject, тесты на отсутствие `gaps`/`correctOrder`/`imageId`; перемешивание не равно ответу; `check` rankorder только при `showAnswers`.
- Забытая ветка в `remapImages` / `collectComboImageIds`.
- Правка `missingLetters.ts` затрагивает standalone.
- Дисбаланс весов: rankorder на 10 карточек = 10 простых блоков (подсказка в редакторе).
- `points: number[]` сейчас упростит шаг 2 (matching/fillblanks).

## Open Questions
1. Rankorder: позиции (рекомендуется) или LIS?
2. Вес rankorder = N карточек, missingletters = число пропусков?
3. Missingletters в combo — только «слово» (без `text`); `answerMode` на блок или общий?
4. Нужна ли в `ComboResult` разбивка по баллам?
5. ADR нужен (рекомендуется); пометить старый план частично устаревшим?
6. Разрешать оценку, если единственный оцениваемый блок — rankorder/missingletters (теперь да)?


## Обновление (2026-12-21, после `rankorder-grading.md` и ADR-0025)
1. Standalone `rankorder` стал оцениваемым (`showAnswers`, `gradingScale`, `customGradingScale` настраиваются).
2. Функцию верных позиций брать из `packages/shared` (`rankOrderCorrectPositions`), не дублировать.
3. Вес блока = N карточек, как в standalone.
4. `check` для `rankorder`-блока в оцениваемом `combo` нужно согласовать с ADR-0025 (безлимитный `check` при оценивании закрыт, один ответ через `finish`).
5. Вопрос «позиции или LIS» решён: позиции.
6. Миграция БД не понадобилась и на `combo` не влияет.
