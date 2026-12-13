# Plan: Прохождение заданий по коду + диалог «Поделиться» с QR-кодом

## Goal
Добавить каждому заданию постоянный цифровой код (`joinCode`, старт с 4 цифр с авто-эскалацией до 5–8 цифр), публичный ввод кода в полосе под `AppHeader` (`POST /api/play/resolve-code`) и единый диалог «Поделиться» с крупным кодом, ссылкой и QR-кодом в кабинете учителя и на странице задания.

## Files to Modify

### Shared (`packages/shared`)
- `packages/shared/schemas/quiz.ts` — константы `JOIN_CODE_MIN_LENGTH = 4`, `JOIN_CODE_MAX_LENGTH = 8`, `joinCodeSchema`, `normalizeJoinCode`, `playResolveCodeInputSchema`, `playResolveCodeResponseSchema`.
- `packages/shared/schemas/quizResponses.ts` — добавить `joinCode: joinCodeSchema` в `quizSummarySchema` и `quizResponseSchema`.
- `packages/shared/schemas/matching.ts` — добавить `joinCode: joinCodeSchema` в `matchingResponseSchema`.
- `packages/shared/schemas/trueFalse.ts` — добавить `joinCode: joinCodeSchema` в `trueFalseResponseSchema`.
- `packages/shared/schemas/fillBlanks.ts` — добавить `joinCode: joinCodeSchema` в `fillBlanksResponseSchema`.
- `packages/shared/schemas/groupSort.ts` — добавить `joinCode: joinCodeSchema` в `groupSortResponseSchema`.
- `packages/shared/schemas/anagram.ts` — добавить `joinCode: joinCodeSchema` в `anagramResponseSchema`.
- `packages/shared/schemas/flipPairs.ts` — добавить `joinCode: joinCodeSchema` в `flipPairsResponseSchema`.
- `packages/shared/schemas/crossword.ts` — добавить `joinCode: joinCodeSchema` в `crosswordResponseSchema`.
- `packages/shared/schemas/wordSearch.ts` — добавить `joinCode: joinCodeSchema` в `wordSearchResponseSchema`.
- `packages/shared/schemas/rankOrder.ts` — добавить `joinCode: joinCodeSchema` в `rankOrderResponseSchema`.
- `packages/shared/schemas/shortAnswer.ts` — добавить `joinCode: joinCodeSchema` в `shortAnswerResponseSchema`.
- `packages/shared/schemas/combo.ts` — добавить `joinCode: joinCodeSchema` в `comboResponseSchema`.
- `packages/shared/schemas/index.ts` — реэкспорт новых констант, схем и типов (`PlayResolveCodeInput`, `PlayResolveCodeResponse`).

### Backend (`apps/api`)
- `apps/api/prisma/schema.prisma` — поле `joinCode String @unique @map("join_code")` в модели `Quiz`.
- `apps/api/src/shared/utils/index.ts` — экспорт `randomJoinCode`, `JOIN_CODE_LENGTH_SCHEDULE`.
- `apps/api/src/features/quizzes/` (`types.ts`, `infrastructure/quizRepository.ts`, `application/createQuiz.ts`, `presentation/quizRoutes.ts`) — хранение, выборка в `listByTeacher` и `QUIZ_SELECT`, генерация `joinCode` с эскалацией длины, отдача в `toQuizResponse`, новый метод `findShareTokenByJoinCode(joinCode)` (по всем типам, `deletedAt: null`).
- 11 остальных фич создания заданий (`matchings`, `trueFalse`, `fillBlanks`, `groupSort`, `anagram`, `flipPairs`, `crossword`, `wordSearch`, `rankOrder`, `shortAnswer`, `combo`) — в каждой: `types.ts` (`joinCode` в `Stored*` и сигнатуре `create`), `infrastructure/*Repository.ts` (`joinCode` в `*_SELECT`, `toStored*`, `create`), `application/create*.ts` (генерация `joinCode` с эскалацией длины на ретраях), `presentation/*Routes.ts` (`joinCode` в ответе создания/получения/обновления).
- `apps/api/src/features/play/limits.ts` — добавить `resolve` (мягкий, как `get`) и `resolveFailure` (строгий на 404).
- `apps/api/src/features/play/types.ts` — интерфейс `PlayJoinCodeSource`.
- `apps/api/src/features/play/presentation/playRoutes.ts` — `POST /resolve-code` (до параметризованных `/:shareToken` маршрутов) с двумя лимитерами.
- `apps/api/src/features/play/index.ts` — экспорт `makeResolveJoinCode` и `PlayJoinCodeSource`.
- `apps/api/src/app.ts` — подключить `resolveJoinCode` и лимитеры `resolve` / `resolveFailure` в `makePlayRouter`.

### Frontend (`apps/web`)
- `apps/web/package.json` — добавить зависимость `uqr` (после проверки `npm audit` и согласия пользователя).
- `apps/web/src/entities/quiz/playApi.ts` — добавить `resolveCode(code: string)`.
- `apps/web/src/entities/quiz/types.ts` — реэкспорт `PlayResolveCodeResponse` (при необходимости).
- `apps/web/src/entities/activity/types.ts` — добавить `joinCode: string` в `Activity`.
- `apps/web/src/entities/activity/ActivityCard.vue` — отображение кода задания на карточке (в режимах `row` и `tile`).
- `apps/web/src/widgets/app-header/AppHeader.vue` — встроить `JoinByCodeBar` под `.app-header__bar`; проверить позиционирование мобильной шторки (`.app-header__menu`) и липкий отступ.
- `apps/web/src/assets/styles/global.scss` — при необходимости добавить `--join-bar-height` и учесть его в `.has-sticky-tabs` (`scroll-padding-top`) и `--z-*` для поповера ошибки.
- `apps/web/src/widgets/my-activities/MyActivities.vue` — заменить копирование ссылки на открытие `ShareActivityDialog` по кнопке «Поделиться».
- `apps/web/src/widgets/my-activities/components/ShareLinkButton.vue` — адаптировать под кнопку «Поделиться» (или заменить на `ShareButton.vue`).
- `apps/web/src/widgets/play-panel/PlayPanel.vue` — сохранять `joinCode` в `ownedActivity` (из уже существующего `quizApi.list`), подключить `ShareActivityDialog`, оживить пункт `'qr'` в `SETTINGS_ITEMS` (убрать из заглушек «скоро»).
- `apps/web/src/shared/i18n/locales/ru.ts`, `en.ts`, `de.ts`, `fr.ts` — переводы для ввода кода, ошибок, бейджа кода на карточке и диалога «Поделиться» / QR.

## Files to Create
- `apps/api/prisma/migrations/<timestamp>_add_quiz_join_code/migration.sql` — миграция БД (добавление колонки, уникальный бэкфилл 4-значных кодов, `NOT NULL`, `UNIQUE`, `CHECK`).
- `apps/api/src/shared/utils/joinCode.ts` — CSPRNG-генератор `randomJoinCode(length)` (`node:crypto` `randomInt`) и расписание эскалации длины `JOIN_CODE_LENGTH_SCHEDULE`.
- `apps/api/src/features/play/application/resolveJoinCode.ts` — use-case `makeResolveJoinCode` с `failureLimiter.reserve(ip)`.
- `apps/web/src/features/join-by-code/JoinByCodeBar.vue` — полоса ввода кода под шапкой (mobile-first 375px, поповер ошибки без скачка высоты).
- `apps/web/src/features/join-by-code/index.ts` — публичный API слайса.
- `apps/web/src/features/share-activity/ShareActivityDialog.vue` — единый диалог «Поделиться» на базе `AppDialog`.
- `apps/web/src/features/share-activity/components/ActivityQrCode.vue` — декларативный SVG QR-код (через `uqr` `encode()`, без `v-html`) + скачивание PNG через `<canvas>`.
- `apps/web/src/features/share-activity/index.ts` — публичный API слайса.

## Steps

### 1. Shared-схемы (`packages/shared`) [small]
- В `packages/shared/schemas/quiz.ts`:
  - Объявить `JOIN_CODE_MIN_LENGTH = 4`, `JOIN_CODE_MAX_LENGTH = 8`, `JOIN_CODE_PATTERN = /^\d{4,8}$/`.
  - Добавить `normalizeJoinCode(raw: string): string` (`raw.replace(/[\s-]+/g, '')`).
  - Добавить `joinCodeSchema = z.string().regex(JOIN_CODE_PATTERN, 'Invalid join code')`.
  - Добавить `playResolveCodeInputSchema = z.object({ code: z.string().transform(normalizeJoinCode).pipe(joinCodeSchema) })` и `playResolveCodeResponseSchema = z.object({ shareToken: shareTokenSchema })`.
- Добавить `joinCode: joinCodeSchema` в `quizSummarySchema`, `quizResponseSchema` и во все 11 остальных `*ResponseSchema` кабинета учителя.
- Убедиться, что `library.ts`, `playActivity.ts` и все `play*ResponseSchema` **не** содержат `joinCode`.
- Потребители изменений в `packages/shared`: все 12 фич в `apps/api/src/features/*`, `apps/api/src/features/play/*`, `apps/web/src/entities/*` (все клиенты кабинета и `playApi`).

### 2. Миграция Prisma — HIGH RISK [medium]
- **HIGH RISK (необратимая миграция с `NOT NULL`, `UNIQUE` и `CHECK` на `quizzes`).**
- Добавить `joinCode String @unique @map("join_code")` в `model Quiz` (`apps/api/prisma/schema.prisma`).
- Создать миграцию с `--create-only` и вручную оформить SQL:
  1. `ALTER TABLE "quizzes" ADD COLUMN "join_code" TEXT;`
  2. Детерминированно-уникальный случайный бэкфилл для всех существующих строк (включая `deleted_at IS NOT NULL`):
     - Использовать пул из `generate_series(1000, 9999)` (9000 кодов, случайно перемешанных через `ORDER BY random()`), сопоставляя по `ROW_NUMBER()`.
     - На случай >9000 строк в таблице — добавить fallback-часть из `generate_series(10000, 99999)` через `UNION ALL` (сначала 4-значные, затем 5-значные).
  3. `ALTER TABLE "quizzes" ALTER COLUMN "join_code" SET NOT NULL;`
  4. `CREATE UNIQUE INDEX "quizzes_join_code_key" ON "quizzes"("join_code");`
  5. `ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_join_code_check" CHECK ("join_code" ~ '^[0-9]{4,8}$');`
- Применить миграцию в dev и test БД, перегенерировать Prisma Client.

### 3. Генерация `joinCode` и обновление всех 12 создателей заданий [large]
- Создать `apps/api/src/shared/utils/joinCode.ts`:
  - `JOIN_CODE_LENGTH_SCHEDULE = [4, 4, 4, 5, 5, 6, 6, 7, 8] as const` (3 попытки 4-значного кода, при коллизиях автоматический плавный переход на 5 → 6 → 7 → 8 цифр без предварительного `COUNT`).
  - `randomJoinCode(length: number): string` через `randomInt(10 ** (length - 1), 10 ** length).toString()` из `node:crypto` (без ведущего нуля, криптографически стойкий RNG).
- Обновить `quizzes` + 11 остальных фич (`matchings`, `trueFalse`, `fillBlanks`, `groupSort`, `anagram`, `flipPairs`, `crossword`, `wordSearch`, `rankOrder`, `shortAnswer`, `combo`):
  - Репозитории: добавить `joinCode: true` в `*_SELECT`, пробросить `joinCode: row.joinCode` в `toStored*`, принимать `joinCode` в `create(...)` и записывать в `prisma.quiz.create({ data: { ..., joinCode } })`.
  - В `quizRepository.ts`: добавить `join_code AS "joinCode"` в raw SQL `listByTeacher`, добавить метод `findShareTokenByJoinCode(joinCode)` (`prisma.quiz.findFirst({ where: { joinCode, deletedAt: null }, select: { shareToken: true } })` — намеренно без фильтра по `type`).
  - Use-cases `create*.ts`: итерировать по `JOIN_CODE_LENGTH_SCHEDULE`, генерируя пару `(shareToken, joinCode)` на каждой попытке; при `null` (P2002) переходить к следующей попытке (унифицировать `createCrossword.ts` / `createWordSearch.ts` с общими хелперами). Опциональная инъекция `generateJoinCode?: (length: number) => string` в deps для unit-тестов.
  - Роутеры `*Routes.ts`: добавить `joinCode` в `to*Response`.
- Проверить `takeLibraryQuiz.ts` (делегирует в 12 `create*` — ничего менять не требуется, копия получает новый `joinCode`) и `libraryRepository.ts` (`joinCode` не выбирается).

### 4. Публичный эндпоинт `POST /api/play/resolve-code` [medium]
- В `apps/api/src/features/play/limits.ts`:
  - `resolve: { max: 120, windowMs: 60_000 }` (как `get`, для школьного NAT).
  - `resolveFailure: { max: 15, windowMs: 15 * 60_000 }` (строгий на 404).
- Создать `apps/api/src/features/play/application/resolveJoinCode.ts` (`makeResolveJoinCode`):
  - Резервировать слот `deps.failureLimiter.reserve(ip)` до обращения к БД (паттерн `login.ts`).
  - Если `!reservation.allowed` → `throw new RateLimitedError(reservation.retryAfterSeconds)`.
  - Искать `shareToken` через `deps.quizzes.findShareTokenByJoinCode(input.code)` (при сбое БД вызвать `reservation.release()` и пробросить ошибку).
  - Если `null` → резерв не снимается, бросить `playQuizNotFound()` (404).
  - Если найден → `reservation.release()`, вернуть `{ shareToken }`.
- В `apps/api/src/features/play/presentation/playRoutes.ts`:
  - Зарегистрировать `router.post('/resolve-code', deps.limiters.resolve.middleware(byIp), ...)` **выше** `/:shareToken` маршрутов.
  - Тело читать через `readJsonBody(c, playResolveCodeInputSchema)`.
- В `apps/api/src/app.ts`: создать лимитеры `resolve` и `resolveFailure`, передать `resolveJoinCode: makeResolveJoinCode({ quizzes, failureLimiter: playLimiters.resolveFailure })` в `makePlayRouter`. В `makeLibraryPlayRouter` этот маршрут **не** добавляется.

### 5. Фронтенд: полоса ввода кода `JoinByCodeBar` [medium]
- **Store не нужен** — достаточно локального состояния (`code`, `isSubmitting`, `errorMessage`).
- В `apps/web/src/entities/quiz/playApi.ts` добавить `resolveCode(code: string)` → `POST /play/resolve-code`.
- Создать `apps/web/src/features/join-by-code/JoinByCodeBar.vue` + `index.ts`:
  - **Mobile-first (375px)**, одна компактная строка под основной полосой шапки: подпись «Ввести код», `<input type="text" inputmode="numeric" autocomplete="off" ...>` (нормализация пробелов/дефисов), кнопка перехода.
  - Показывается всем (гостям и авторизованным учителям).
  - При ошибке (пустой/неверный формат, 404 «Код не найден», 429 «Слишком много попыток», сетевая ошибка) показывать всплывающий поповер (`position: absolute; top: calc(100% + 6px)`, `role="alert"`) — **высота шапки не скачет**. Скрывать поповер при вводе, `Escape` или клике снаружи.
  - При успехе → очистить поле и перейти на страницу задания `/play/${encodeURIComponent(shareToken)}`.
- Встроить `<JoinByCodeBar />` в `AppHeader.vue` сразу после `.app-header__bar`. Проверить `z-index` (через каскад `--z-*` в `global.scss`), наложение мобильной шторки (`.app-header__menu`) и `scroll-padding-top` в `.has-sticky-tabs`.

### 6. Фронтенд: единый диалог «Поделиться» с QR-кодом [medium]
- **Store не нужен** — локальное состояние (`copiedTarget`, таймер сброса статуса, `copyError`).
- Установить `uqr` в `apps/web` (после проверки `npm audit` и согласия пользователя; пересобрать Docker с `-V`).
- Создать `apps/web/src/features/share-activity/`:
  - `components/ActivityQrCode.vue`:
    - Принимает `url: string`, `filename?: string`.
    - Вызывает `encode(url)` из `uqr`, строит SVG-путь `<path :d="..." />` из boolean-матрицы декларативно в `<template>` (**без `v-html`**!).
    - Кнопка «Скачать QR»: рисует ту же матрицу на `<canvas>` (с белой рамкой quiet zone) и скачивает PNG.
  - `ShareActivityDialog.vue`:
    - На базе `AppDialog` (`v-model:open`, пропсы: `title: string`, `shareUrl: string`, `joinCode?: string | null`).
    - Блок кода (только если `joinCode` передан): крупный код (`var(--font-display)`, `font-variant-numeric: tabular-nums`) + кнопка «Скопировать код» с видимым статусом.
    - Кнопка «Скопировать ссылку» с видимым статусом.
    - `ActivityQrCode` для `shareUrl`.
    - Кнопка «Закрыть» в `#actions`.
  - `index.ts`: экспорт `ShareActivityDialog`.

### 7. Фронтенд: интеграция в `MyActivities` / `ActivityCard` и `PlayPanel` [medium]
- `apps/web/src/entities/activity/types.ts`: добавить `joinCode: string` в `Activity`.
- `apps/web/src/entities/activity/ActivityCard.vue`: показать компактный бейдж с кодом задания (`tabular-nums`), чтобы учитель видел код сразу на карточке (в видах `row` и `tile`).
- `apps/web/src/widgets/my-activities/MyActivities.vue` + `ShareLinkButton.vue`:
  - Заменить «Скопировать ссылку» на кнопку «Поделиться» (иконка share, в `compact`-режиме плиток — только иконка с `aria-label` и `title`).
  - По клику открывать `ShareActivityDialog` с `title`, `shareUrl = playUrl(activity.shareToken)` и `joinCode = activity.joinCode`.
- `apps/web/src/widgets/play-panel/PlayPanel.vue`:
  - Расширить `ownedActivity` до `{ id: string; type: ActivityKind; joinCode: string } | null`, заполнять `joinCode: match.joinCode` из уже выполняемого `quizApi.list(accessToken)`.
  - Подключить `ShareActivityDialog` с `shareUrl = shareLink()` и `joinCode = ownedActivity?.joinCode ?? null`.
  - В `SETTINGS_ITEMS`: сделать пункт `'qr'` живой кнопкой (убрать `disabled` и бейдж «скоро»), открывающей `ShareActivityDialog` (и закрывающей меню шестерёнки); `'embed'` остаётся со «скоро».
  - Кнопку «Скопировать ссылку» в `.play-panel__actions` заменить на «Поделиться» (или оставить «Поделиться» единым входом, чтобы учитель сразу видел и код, и ссылку, и QR).

### 8. Локализация (4 языка) [small]
- Добавить ключи во все 4 локали (`apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts`):
  - `joinByCode`: подпись «Ввести код», плейсхолдер, кнопка, ошибки (`invalid`, `notFound`, `rateLimited`, `failed`).
  - `shareDialog`: заголовок «Поделиться», «Код задания», «Скопировать код» / «Код скопирован», «Скопировать ссылку» / «Ссылка скопирована», «Скачать QR», «Закрыть».
  - `teacher.activities`: «Поделиться», бейдж «Код {code}».
  - `playPanel`: обновить подписи (использовать «учащийся» в `ru.ts`, никогда «ученик»).
- После правки локалей выполнить `docker restart nataskium-web-1`.

### 9. Тесты и проверки (по сигналу пользователя) [medium]
- Unit-тесты `packages/shared`: `joinCodeSchema`, `normalizeJoinCode`, `playResolveCodeInputSchema`.
- Unit-тесты `apps/api`: `randomJoinCode`, `resolveJoinCode` (успех, 404, 429 по `failureLimiter`, освобождение резерва при ошибке БД), эскалация длины в `createQuiz` при коллизиях.
- Интеграционные тесты `apps/api`: создание всех типов генерирует уникальный `joinCode`, `GET /api/quizzes` отдаёт `joinCode`, `GET /api/library` и `GET /api/play/:shareToken` НЕ отдают `joinCode`, `POST /api/play/resolve-code` резолвит активное задание и возвращает 404 на удалённое (`deletedAt !== null`).
- Unit-тесты `apps/web`: `JoinByCodeBar`, `ShareActivityDialog`, `ActivityQrCode`, обновлённые тесты `ActivityCard` / `MyActivities` / `PlayPanel`.
- Проверка `lint`, `typecheck`, `npm audit`, визуальная проверка в браузере на 375px (mobile-first).

## Risks & Edge Cases
- **Prisma-миграция (HIGH RISK):** необратимая; перед деплоем на прод обязателен бэкап БД. Бэкфилл в миграции должен гарантировать уникальность кодов даже при наличии мягко удалённых строк (`deleted_at IS NOT NULL`).
- **Перебор 4-значных кодов:** защищён `POST` (код не в URL-логах) + строгим лимитом `resolveFailure` на IP. Поскольку rate limiter in-memory, допустима только одна реплика `api`.
- **Школьный NAT:** общий лимитер `resolve` мягкий (`120/мин`), а `resolveFailure` считает только неудачные попытки (404), чтобы класс из 30 учащихся с одного IP мог одновременно ввести верный код.
- **Утечка `joinCode`:** код никогда не отдаётся в `GET /api/play/:shareToken`, `GET /api/library` и `GET /api/library/play/:number`. На `/play/:token` код появляется только если авторизованный учитель является владельцем задания (через `quizApi.list`).
- **Коллизии при создании:** при `P2002` на `share_token` или `join_code` в транзакции Postgres попытка откатывается целиком, следующая попытка идёт в новой транзакции с новым `shareToken` и `joinCode` по расписанию `[4, 4, 4, 5, 5, 6, 6, 7, 8]`.
- **Изменение высоты `AppHeader`:** добавление полосы `JoinByCodeBar` под `.app-header__bar` влияет на мобильную шторку (`.app-header__menu`) и `scroll-padding-top` в кабинете учителя — нужно синхронно проверить и скорректировать CSS-переменные.
- **Безопасность QR-кода:** `ActivityQrCode` строит SVG из boolean-матрицы `uqr` без `v-html`.
- **Новая зависимость (`uqr`):** проверить `npm audit` до установки; после установки пересобрать Docker-образы с `-V`.
- **Soft delete:** удалённое задание (`deletedAt !== null`) не резолвится по коду (404), а его код остаётся зарезервированным до физического purge, чтобы исключить случайное попадание учащегося в чужое новое задание.

## Open Questions
1. **Порог `resolveFailure`:** подходит ли `15 неудач / 15 мин` на IP (защищает 4-значный код от перебора, но терпит опечатки нескольких учащихся за школьным NAT)?
2. **Кнопка в `PlayPanel.vue`:** заменить «Скопировать ссылку» на «Поделиться» (открывает `ShareActivityDialog`) + сделать пункт «QR-код» в меню шестерёнки тоже открывающим этот диалог, или оставить «Скопировать ссылку» отдельной кнопкой, а диалог открывать из «Поделиться» / «QR-код»?
3. **Навигация после ввода кода в `JoinByCodeBar`:** переходить на `localePath('/play/<token>')` (сохраняя текущий язык сайта) или на `/play/<token>` без языкового префикса (чтобы сработал редирект по языку браузера `usePlayLocaleRedirect`)?
4. **Отображение `JoinByCodeBar` на странице игры (`/play/:token`):** показывать на всех страницах (включая `play.vue`), или скрывать в `play.vue`, где учащийся уже открыл задание?
5. **Режим проектора в `ShareActivityDialog`:** достаточно ли крупного кода и QR прямо в `AppDialog`, или нужна дополнительная кнопка «Увеличить на весь экран» для показа на интерактивной доске?
