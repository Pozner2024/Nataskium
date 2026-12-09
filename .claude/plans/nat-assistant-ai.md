# Plan: Nat Assistant AI (v2)

## Goal
Подключить существующий OpenAI-совместимый `AiProvider` к виджету «Нат-помощник» в гибридном режиме: локальная база знаний и чипсы отвечают мгновенно, а ненайденные свободные вопросы отправляются на новый публичный эндпоинт `POST /api/assistant/ask` с опциональной авторизацией, многоуровневыми лимитами и защитой от prompt injection.

## Files to Modify
- `packages/shared/schemas/index.ts` — реэкспорт схем, констант и типов ассистента из `./assistant`
- `apps/api/src/shared/middleware/requireAuth.ts` — добавить `makeOptionalAuth` и `optionalTeacherId?: string` в `ContextVariableMap`
- `apps/api/src/shared/middleware/index.ts` — реэкспорт `makeOptionalAuth`
- `apps/api/src/app.ts` — подключить роутер `ASSISTANT_ROUTES_BASE_PATH` (`/api/assistant`), фабрику `makeAskAssistant` с существующим `aiProvider`, `makeOptionalAuth`, `makeClientIpResolver` и лимитеры ассистента
- `apps/web/src/widgets/nat-assistant/types.ts` — переиспользовать `AssistantContext` из `@nataskium/shared/schemas` вместо локального дублирования
- `apps/web/src/widgets/nat-assistant/useNatAssistant.ts` — гибридный вызов API при промахе локального поиска, опциональная авторизация через `useAuthStore` / `authorizedRequest`, `AbortController` + счётчик запросов, мягкая обработка `429` и `503`/сетевых ошибок
- `apps/web/src/widgets/nat-assistant/NatAssistant.vue` — добавить `:maxlength="ASSISTANT_QUESTION_MAX_LENGTH"` на `<input>`, сохранить вывод строго через `{{ }}` (без `v-html`)
- `apps/web/src/shared/i18n/locales/ru.ts` — добавить ключи `natAssistant.rateLimitGuest`, `natAssistant.rateLimitTeacher`, `natAssistant.unavailableAnswer`
- `apps/web/src/shared/i18n/locales/en.ts` — добавить те же ключи (EN)
- `apps/web/src/shared/i18n/locales/de.ts` — добавить те же ключи (DE, обращение `Sie`)
- `apps/web/src/shared/i18n/locales/fr.ts` — добавить те же ключи (FR, обращение `vous`, `\u00a0` перед пунктуацией)

## Files to Create
- `packages/shared/schemas/assistant.ts` — `ASSISTANT_CONTEXTS`, `ASSISTANT_QUESTION_MAX_LENGTH`, `ASSISTANT_ANSWER_MAX_LENGTH`, `assistantContextSchema`, `assistantAskInputSchema`, `assistantAskResponseSchema` и типы
- `apps/api/src/features/assistant/types.ts` — типы `AskAssistantUseCase`, `AssistantLimiters`, `AssistantSlotLimits`, `AssistantRouterDeps`
- `apps/api/src/features/assistant/limits.ts` — константы `ASSISTANT_LIMITS` (лимиты гостя, учителя, глобальные потолки, concurrency)
- `apps/api/src/features/assistant/application/assistantErrors.ts` — `assistantUnavailable()` (503) и `assistantInvalidOutput()` (502)
- `apps/api/src/features/assistant/application/buildAssistantPrompt.ts` — сборка system/user сообщений, фактическая справка о Nataskium, контекст страницы, защита от prompt injection (`<user_question>`)
- `apps/api/src/features/assistant/application/askAssistant.ts` — use-case `makeAskAssistant({ provider })` с очисткой `<think>...</think>` и проверкой длины ответа
- `apps/api/src/features/assistant/presentation/assistantSlots.ts` — in-memory трекер одновременных запросов (`total` + `perCaller`), по паттерну `features/ai/presentation/aiSlots.ts`
- `apps/api/src/features/assistant/presentation/assistantRoutes.ts` — Hono-роутер `POST /api/assistant/ask` с опциональной авторизацией, резервированием и возвратом квот при `503`
- `apps/api/src/features/assistant/index.ts` — публичный barrel-экспорт фичи
- `apps/web/src/widgets/nat-assistant/assistantApi.ts` — обёртка `apiRequest` для `POST /assistant/ask` с таймаутом `20_000 мс` и поддержкой `AbortSignal`

## Steps

### 1. Shared-схемы и контракты [small]
**Слой:** `packages/shared/schemas/`
- Создать `packages/shared/schemas/assistant.ts`:
  - `ASSISTANT_CONTEXTS = ['home', 'library', 'editor', 'teacher', 'auth'] as const`
  - `ASSISTANT_QUESTION_MAX_LENGTH = 400`
  - `ASSISTANT_ANSWER_MAX_LENGTH = 2000`
  - `assistantContextSchema = z.enum(ASSISTANT_CONTEXTS)`
  - `assistantAskInputSchema = z.strictObject({ question: requiredText(ASSISTANT_QUESTION_MAX_LENGTH), context: assistantContextSchema, locale: localeSchema })`
  - `assistantAskResponseSchema = z.object({ answer: z.string().min(1).max(ASSISTANT_ANSWER_MAX_LENGTH) })`
- Реэкспортировать всё в `packages/shared/schemas/index.ts`.

### 2. Опциональная авторизация в API [small]
**Слой:** `apps/api/src/shared/middleware/`
- В `requireAuth.ts`:
  - Расширить `ContextVariableMap` полем `optionalTeacherId?: string`, не меняя `teacherId: string`.
  - Добавить `makeOptionalAuth(verifyAccessToken: VerifyAccessToken): MiddlewareHandler`:
    - Без `Authorization` → гость (`optionalTeacherId` не задан).
    - Невалидный / просроченный `Bearer` → `401 UnauthorizedError`, чтобы фронтенд учителя обновил токен через `authorizedRequest` (и при провале refresh откатился на гостя).
    - Валидный `Bearer` → `c.set('optionalTeacherId', claims.teacherId)`.
- Реэкспортировать `makeOptionalAuth` в `apps/api/src/shared/middleware/index.ts`.

### 3. Application-слой фичи `assistant` [medium]
**Слой:** `apps/api/src/features/assistant/application/`
- `assistantErrors.ts`: `assistantUnavailable()` (503), `assistantInvalidOutput()` (502).
- `buildAssistantPrompt.ts`:
  - `sanitizeQuestion(text)` — удаление тегов `<user_question>` / `</user_question>`.
  - Системный промпт: роль Ната, фактическая справка о Nataskium (12 типов игр, шкалы оценок только по %, ссылка без регистрации, результаты не сохраняются, библиотека, ИИ-генерация, таймер, вход учителя), текущий контекст страницы, формат (2–4 предложения, чистый текст без Markdown, терминология локали), защита области и от prompt injection.
  - Пользовательское сообщение в `<user_question>...</user_question>`.
- `askAssistant.ts`:
  - `makeAskAssistant({ provider })`: если `provider === null` → 503; `temperature: 0.3`, `maxTokens: 300`; при `ExternalServiceError` логировать только `service` и `status` (без текста вопроса и ПДн) → 503; очищать `<think>...</think>` и обрезать длину.

### 4. Лимиты, Presentation-слой и wiring в `app.ts` [medium]
**Слой:** `apps/api/src/features/assistant/` + `apps/api/src/app.ts`
- `limits.ts`:
  - гость: `5/час` на IP + `200/день` общий гостевой потолок;
  - учитель: `5/мин` + `25/день` на `teacherId`;
  - общий дневной потолок: `1000/день`;
  - concurrency: `total: 6, perCaller: 1`, `busyRetryAfterSeconds: 3`.
- `presentation/assistantSlots.ts`: трекер одновременных запросов по паттерну `features/ai/presentation/aiSlots.ts`.
- `presentation/assistantRoutes.ts`: `POST /api/assistant/ask` с `optionalAuth`, валидацией до резервирования квот, резервированием «локальная → общая», возвратом квот при `503`.
- `app.ts`: подключить роутер с существующим `aiProvider`, `makeOptionalAuth` и `makeClientIpResolver`.

### 5. Фронтенд: API-клиент и гибридная логика виджета [medium]
**Слой:** `apps/web/src/widgets/nat-assistant/`
- Создать `assistantApi.ts` (`POST /assistant/ask`, таймаут `20_000 мс`, `AbortSignal`).
- Обновить `types.ts`: переиспользовать `AssistantContext` из `@nataskium/shared/schemas`.
- Обновить `useNatAssistant.ts`:
  - Чипсы и совпадения `findAssistantAnswer` — мгновенно локально.
  - При `match === null` — вызов `POST /assistant/ask` с опциональной авторизацией (`authorizedRequest` для вошедшего учителя с откатом на гостя при 401; без токена для гостя).
  - `AbortController` + счётчик последовательности для отмены/игнорирования устаревших ответов.
  - Мягкая обработка `429` (отдельные тексты для гостя и учителя) и `503`/сетевых ошибок.
- Обновить `NatAssistant.vue`: добавить `:maxlength="ASSISTANT_QUESTION_MAX_LENGTH"` на `<input>`, оставить вывод строго через `{{ }}`.

### 6. Локализация (4 языка) [small]
**Слой:** `apps/web/src/shared/i18n/locales/`
- Добавить `natAssistant.rateLimitGuest`, `natAssistant.rateLimitTeacher`, `natAssistant.unavailableAnswer` в `ru.ts`, `en.ts`, `de.ts`, `fr.ts`.
- После правки локалей перезапустить `docker restart nataskium-web-1`.

### 7. Проверки и тесты (по разрешению пользователя) [medium]
- Unit-тесты API: `buildAssistantPrompt.test.ts`, `askAssistant.test.ts`, `assistantRoutes.test.ts`.
- Unit-тесты Web: `knowledgeBase.test.ts`, `NatAssistant.test.ts` (гибрид, отмена, 429/503).
- `npm run lint` и `npm run typecheck`.

## Risks & Edge Cases
- In-memory лимитеры и слоты рассчитаны на одну реплику `api`.
- За школьным NAT неавторизованные учителя делят один IP (`5/час`), но вход в аккаунт сразу даёт персональные `25/день`.
- Вопросы не сохраняются в БД и не пишутся в логи.
- Блоки `<think>...</think>` от reasoning-моделей (Qwen3) очищаются на сервере.
- Миграции БД, новые зависимости и правки `src/shared/nat/` не требуются.

## Open Questions
1. Подходят ли глобальные потолки: `guestGlobalDay = 200/день`, `globalDay = 1000/день`, `concurrent = { total: 6, perCaller: 1 }`?
2. Подтверждаем ли `401` при явно переданном просроченном `Bearer` (чтобы `authorizedRequest` прозрачно обновил токен учителя и не уронил его в гостевой лимит `5/час`)?
3. Во время `isTyping` разрешаем отправить новый вопрос с отменой предыдущего через `AbortController` (как в плане) или блокируем форму до прихода ответа?
