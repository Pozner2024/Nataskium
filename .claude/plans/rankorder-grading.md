# Plan: оценивание в «Расставь по порядку» (`rankorder`), standalone

> Составлен агентом `planner`. Не проверены: миграции и CHECK БД, тесты, i18n, `RankOrderEditor.vue`, `RankOrderResult.vue`, код статистики, AI — проверить grep-ом перед работой.

## Goal
Учитель может включить оценку (стандартные шкалы и своя) и показ правильных ответов в `rankorder`. Процент по позициям: карточка верна, если стоит на своём месте; вес = N карточек (3..10). Оценка считается сервером по финальному ответу.

## Что выяснено
- `rankOrderInputSchema`/`ResponseSchema`: `showAnswers: z.literal(false)`, `gradingScale: z.literal(null)`, нет `customGradingScale`.
- Репозиторий не читает/пишет `customGradingScale`; `activityParser.ts` форсит `showAnswers:false`, `gradingScale:null`.
- `PlayableRankOrder` без `id`, `showAnswers`, `gradingScale`, `customGradingScale`.
- Есть только `POST /rank-order/check`: без гейта `showAnswers`, безлимитный, отдаёт `correctPositions` и `allCorrect`. `finish` нет.
- Клиент: игра заканчивается, когда `check` вернул `allCorrect`, или по таймеру. Процента нет — «тренажёр».
- Template-switch: `rankorder` только источник; правки `convert.ts` не нужны, но настройки источника станут реальными.
- `summarizeQuiz(points[], scale, custom)` подходит без изменений (верная карточка = `QUESTION_POINTS`).
- В статистике (ADR-0022) rankorder не поддерживается.

## Безопасная схема (рекомендуется)
Проблема: безлимитный `check` при оценивании позволяет подобрать порядок.

| `gradingScale` | `showAnswers` | Режим |
|---|---|---|
| `null` | `true` | практика (как сейчас): `check` до победы, оценки нет |
| `null` | `false` | один ответ: «Готово» → `finish` → процент, без review |
| задана | `true` | один ответ: «Проверить» → `finish` → процент, оценка, review |
| задана | `false` | один ответ: «Готово» → `finish` → процент и оценка, без review |

- В режиме «один ответ» кнопка отправляет порядок в `finish` один раз, доска блокируется. Промежуточного `check` нет.
- `checkRankOrder` → 404, если `!showAnswers` или `gradingScale !== null`.
- Таймер: по истечении лимита вызывается `finish` с текущим порядком (ADR-0012).
- В play-ответ добавить `showAnswers` и `isGraded` (шкала и пороги не отдаются).
- Принятый риск: сервер без состояния не запретит повторные `finish` (перезагрузка = новое перемешивание).
- Альтернатива B (клиентская блокировка поверх `check`) — не рекомендуется.

## Files to Modify
**shared:** `schemas/rankOrder.ts` (ослабить input/response, `customGradingScale`, `refineCustomGradingScale`, play-поля, finish-схемы), функция `rankOrderCorrectPositions` рядом с `rankOrderKey` (общая для check, finish и будущего combo), `schemas/index.ts`.

**api:** `rankOrderRepository.ts` (`customGradingScale`), `activityParser.ts`, `play/types.ts`, `resolvePlayableActivity.ts`, `getPlayActivity.ts`, `checkRankOrder.ts` (гейт), `playRoutes.ts` (+ `POST /:shareToken/rank-order/finish`, лимитер `finish`), `app.ts`. Проверить: `createRankOrder`, `updateRankOrder`, роуты, `copyActivityImages`, `takeLibraryQuiz`, `createActivityCopy`, `activityThumbnail`, AI-ветку.

**web:** `entities/rank-order` (`newRankOrder`: `showAnswers: true`, `gradingScale: null`; `rankOrderPlayApi.finish`), `widgets/rank-order-editor/store.ts` и `RankOrderEditor.vue`, `features/activity-settings/ActivitySettings.vue` (`hasGradingAndAnswers` не исключает rankorder; `HINT_KEYS`), `widgets/rank-order-play` (store, `RankOrderBoard.vue`, `RankOrderResult.vue`), i18n `ru/en/de/fr` (`rankOrderPlay.*`, `teacher.rankOrderSettings.*`, `editorCheatSheet.rankorder.settings`), `docker restart nataskium-web-1`.

**docs:** `architecture.md`, новый ADR `00NN-rankorder-grading.md` (режимы, вес N, принятый риск подбора).

## Files to Create
- `apps/api/src/features/play/application/finishRankOrder.ts` (+ тесты).
- Миграция данных (см. шаг 2).

## Steps
1. Shared-схемы и `rankOrderCorrectPositions` [medium].
2. Миграция данных и CHECK [medium, high risk]: проверить CHECK про «без оценки»; вероятно `UPDATE quizzes SET show_answers = true WHERE type = 'rankorder'`, иначе все существующие задания перейдут из практики в «один ответ». Бэкап, прогон на `db-test`, откат.
3. Репозиторий и парсер [small]; проверить наследование настроек при template-switch и копирование `customGradingScale` из библиотеки.
4. Play API: GET, check, finish [medium].
5. Редактор и `ActivitySettings` [medium].
6. Игра и результат [large].
7. i18n и шпаргалки [small].
8. ADR и документация [small].
9. Тесты — только по сигналу пользователя [medium].

## Risks
- Миграция и CHECK — данные существующих заданий.
- Подбор порядка через повторные `finish` (~N², лимит 120/мин) и `review.correctOrder` при `showAnswers:true` — принятый класс риска, зафиксировать в ADR.
- Утечки: `review` и `check` строго по гейту; play-ответ без `correctPositions`, `imageId`.
- Смена настроек меняет `version` (409 как сейчас).
- Метрика хрупкая: один сдвиг обнуляет позиции (решение пользователя: позиции).
- Template-switch: копии не должны получать неподходящие `showAnswers` и шкалу.

## Обновления для combo-плана (дописать в `combo-more-block-kinds.md`)
1. Standalone rankorder больше не безоценочный.
2. Функцию позиций брать из shared.
3. Вес = N карточек.
4. `check` rankorder в оцениваемом combo позволяет подобрать порядок — согласовать со схемой «один ответ» (фиксация блока после первой проверки или `check` недоступен).
5. Вопрос «позиции или LIS» решён: позиции.
6. Миграция данных на combo не влияет (JSONB).

## Open Questions
1. Схема A (`finish`, `check` закрыт при оценивании) подходит?
2. Практика (без оценки + показ ответов) остаётся как сейчас, а «без оценки и без показа» — «один ответ» с процентом?
3. Дефолт новых заданий: `showAnswers: true`, `gradingScale: null`?
4. Миграция `show_answers = true` для старых rankorder — согласна? Бэкап/откат?
5. Подключать ли rankorder к статистике (ADR-0022) — отдельным планом?
6. Показывать ли процент и «N из M» при «без оценки»?
7. Кнопка при `showAnswers:false`: «Готово» или «Завершить»?
8. Оценивание в AI-черновике — по умолчанию выключено?
