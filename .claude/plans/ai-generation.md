# План: ИИ-генерация заданий (v1 — викторина)

## Goal
Подключить генерацию заданий с помощью ИИ через универсальный OpenAI-совместимый провайдер (`POST /api/ai/generate`, контракт сразу под все 4 типа, реализация v1 — `quiz`) и интегрировать её с готовыми формами `AiActivityForm` (`/teacher/ai`) и `AiInlineGenerator` (`QuizEditor`).

---

## Files to Create

### Shared (`packages/shared`)
- `packages/shared/schemas/ai.ts` — общие константы (`AI_PROMPT_MAX_LENGTH`, `AI_AGE_RANGES`, `AI_ITEM_COUNT_BOUNDS`), Zod-схемы запроса (`aiGenerateInputSchema`, discriminated union по `kind`), ответа (`aiGenerateResponseSchema`, discriminated union по `kind`) и строгая схема вопроса викторины от ИИ (`aiQuizQuestionSchema`).

### Backend (`apps/api`)
- `apps/api/src/shared/infrastructure/aiProvider.ts` — порт `AiProvider`, OpenAI-совместимый HTTP-клиент `makeOpenAiCompatibleProvider` на встроенном `fetch` + `AbortSignal.timeout` (по паттерну `imageStorage.ts`), фабрика `createAiProvider(env)`.
- `apps/api/src/shared/infrastructure/aiProvider.test.ts` — unit-тесты клиента (таймаут, 4xx/5xx → `ExternalServiceError`, отсутствие утечки ключа/контента в ошибке, `createAiProvider` возвращает `null` при неполном env).
- `apps/api/src/features/ai/types.ts` — типы фичи (`AiGenerateUseCase`, `AiLimiters`, `AiSlotLimits`, `AiRouterDeps`).
- `apps/api/src/features/ai/limits.ts` — лимиты генерации (`AI_LIMITS`: минутный/дневной на учителя, глобальный дневной потолок бюджета, лимит одновременных запросов).
- `apps/api/src/features/ai/application/aiErrors.ts` — фабрики ошибок `aiUnavailable()` (503), `aiUnsupportedKind()` (501), `aiInvalidOutput()` (502).
- `apps/api/src/features/ai/application/buildQuizPrompt.ts` — чистая функция построения `system` + `user` сообщений с защитой от prompt injection и строгими ограничениями формата/длин/языка/возраста.
- `apps/api/src/features/ai/application/parseQuizOutput.ts` — чистая функция извлечения и валидации JSON из ответа LLM (удаление `<think>...</think>`, markdown-оград, извлечение JSON-объекта, Zod-валидация совместимая с `quizInputSchema`).
- `apps/api/src/features/ai/application/generateActivity.ts` — use-case `makeGenerateActivity({ provider })` (проверка `provider !== null`, ветвление по `kind`, 1 retry при невалидном JSON/схеме, маппинг `ExternalServiceError` → 503 без логирования промпта).
- `apps/api/src/features/ai/application/generateActivity.test.ts` — unit-тесты use-case, `buildQuizPrompt` и `parseQuizOutput` (включая `<think>`, fences, retry, 501/502/503).
- `apps/api/src/features/ai/presentation/aiSlots.ts` — трекер одновременных генераций (`total`, `perTeacher`) по паттерну `features/quiz-images/presentation/uploadSlots.ts`.
- `apps/api/src/features/ai/presentation/aiRoutes.ts` — Hono-роутер `makeAiRouter` (`AI_ROUTES_BASE_PATH = '/api/ai'`, `POST /generate`).
- `apps/api/src/features/ai/index.ts` — публичный API фичи.
- `apps/api/tests/integration/ai.int.test.ts` — интеграционные тесты маршрута `POST /api/ai/generate` (с фейковым `AiProvider` в `createApp`: 401, 400, 501, 503 при `null`, 200, 429 по лимитам, 503 `ServiceBusyError` при параллельном запросе).

### Frontend (`apps/web`)
- `apps/web/src/features/ai-activity-form/aiApi.ts` — HTTP-клиент `aiApi.generate(input, accessToken, signal?)` через `apiRequest` с увеличенным `timeoutMs`.
- `apps/web/src/features/ai-activity-form/useAiGenerate.ts` — composable с состоянием `isGenerating`, `errorMessage`, отменой при размонтировании (`AbortController`), маппингом статусов `ApiError` → ключи i18n.
- `apps/web/src/features/ai-activity-form/types.ts` — типы событий `@generated` (`AiFormGeneratedPayload` для `AiActivityForm` с настройками формы, `AiAuthorizedRunner` для передачи `authorizedRequest` сверху по ФСД).

### Документация
- `docs/adr/0020-ai-activity-generation.md` — ADR по архитектуре ИИ-генерации, выбору OpenAI-совместимого порта без SDK, лимитам бюджета и контракту v1.

---

## Files to Modify

### Shared (`packages/shared`)
- `packages/shared/schemas/index.ts` — реэкспорт констант, схем и типов из `./ai`.

### Backend (`apps/api`)
- `apps/api/src/shared/config/env.ts` — добавить `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS` (опциональные, валидируются группой «все 3 вместе или ни одной»; `https://` в `production`, `http://` допустим вне `production`).
- `apps/api/src/shared/infrastructure/index.ts` — реэкспорт `createAiProvider`, `makeOpenAiCompatibleProvider`, типов `AiProvider`, `AiMessage`, `AiChatOptions`.
- `apps/api/src/app.ts` — добавить `aiProvider: AiProvider | null` в `AppDeps`, смонтировать `AI_ROUTES_BASE_PATH` с `makeAiRouter` и лимитерами из `AI_LIMITS`.
- `apps/api/src/index.ts` — создать `const aiProvider = createAiProvider(env)` и передать в `createApp(...)`.
- `apps/api/tests/**` — добавить `aiProvider: null` в дефолтные `AppDeps` хелперов.
- `.env.example` — задокументировать `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS`.

### Frontend (`apps/web`)
- `apps/web/src/shared/api/apiClient.ts` — опциональный `signal?: AbortSignal` в `RequestOptions` (объединяется с `AbortSignal.timeout(...)` через `AbortSignal.any`).
- `apps/web/src/features/ai-activity-form/constants.ts` — переиспользовать `AI_PROMPT_MAX_LENGTH`, `AI_AGE_RANGES`, `AI_ITEM_COUNT_BOUNDS` из `@nataskium/shared/schemas`.
- `apps/web/src/features/ai-activity-form/AiActivityForm.vue` — подключить `useAiGenerate`, принять проп `runAuthorized`, заблокировать форму на время генерации (`aria-busy`), показывать ошибки, на успехе эмитить `@generated`.
- `apps/web/src/features/ai-activity-form/AiInlineGenerator.vue` — подключить `useAiGenerate`, принять пропы `runAuthorized` и `maxCount?: number`, заблокировать контролы во время генерации, на успехе закрыть панель и эмитить `@generated`.
- `apps/web/src/features/ai-activity-form/index.ts` — экспортировать новые типы.
- `apps/web/src/widgets/quiz-editor/store.ts` — добавить `applyGeneratedDraft(draft)` и `applyInlineGenerated(payload)`.
- `apps/web/src/widgets/quiz-editor/index.ts` — экспортировать `useQuizEditorStore`.
- `apps/web/src/widgets/quiz-editor/QuizEditor.vue` — передать `:run-authorized="authorizedRequest"` и `:max-count="remainingQuestions"` в `AiInlineGenerator`, обработать `@generated`.
- `apps/web/src/pages/TeacherAiPage.vue` — передать `:run-authorized="authorizedRequest"` в `AiActivityForm`, по `@generated` для `quiz` вызвать `quizEditorStore.applyGeneratedDraft(...)` и `navigateTo(localePath(TEACHER_PATHS.quizNew))`.
- `apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts` — добавить ключи ошибок, ожидания и статусов в `aiForm`.

### Документация
- `docs/adr/README.md` — добавить строку для `0020-ai-activity-generation.md`.

---

## Steps

### 1. Shared-контракт (`packages/shared/schemas/ai.ts`) [small]
- Константы `AI_PROMPT_MAX_LENGTH`, `AI_AGE_RANGES`, `AI_ITEM_COUNT_BOUNDS`.
- `aiGenerateInputSchema` и `aiGenerateResponseSchema` (discriminated union по `kind`), строгая `aiQuizQuestionSchema` (совместима с `quizInputSchema`).

### 2. Конфигурация env и инфраструктурный порт `AiProvider` (`apps/api`) [medium]
- `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS` в `env.ts`.
- `AiProvider` + `makeOpenAiCompatibleProvider` (чистый `fetch`, 0 новых зависимостей) + `createAiProvider`.

### 3. Фича `apps/api/src/features/ai` (application + presentation + limits) [large]
- `AI_LIMITS` (`3/мин` и `20/сутки` на учителя, `200/сутки` глобально, `1` одновременный на учителя, `4` всего).
- `buildQuizPrompt` (защита от prompt injection через `<teacher_topic>`), `parseQuizOutput` (вырезает `<think>...</think>` и markdown-ограды, валидирует Zod), `generateActivity` (1 retry при невалидном JSON, 501/502/503).
- `aiSlots` + `aiRoutes` (`POST /api/ai/generate` под `requireAuth`, возврат квоты через `release()` при `501`/`503`).
- Подключение в `app.ts` и `index.ts`.

### 4. Фронтенд: API, composable и ФСД-интеграция (`apps/web`) [medium]
- `signal?: AbortSignal` в `apiClient.ts`.
- `aiApi.ts` (`timeoutMs = 120_000`) + `useAiGenerate.ts` (`AbortController` при unmount, маппинг ошибок).
- `runAuthorized` + `@generated` в `AiActivityForm.vue` и `AiInlineGenerator.vue` (без нарушений ФСД).
- `applyGeneratedDraft` и `applyInlineGenerated` в `useQuizEditorStore`, подключение в `TeacherAiPage.vue` и `QuizEditor.vue`.
- Локали (4 языка) + `docker restart nataskium-web-1`.

### 5. ADR и документация [small]
- `docs/adr/0020-ai-activity-generation.md` и обновление `docs/adr/README.md`.

---

## Success Criteria
- `POST /api/ai/generate` без токена → `401`; невалидное тело → `400`; неподдерживаемый тип → `501`; без env → `503`.
- С провайдером (или локальным LM Studio `qwen3-14b-mlx`) возвращает валидный JSON, совместимый с `quizInputSchema`.
- На `/teacher/ai` генерация викторины открывает `/teacher/quiz/new` с заполненными заголовком, вопросами и настройками (`isDirty = true`).
- В `QuizEditor` `AiInlineGenerator` заменяет пустой стартовый вопрос или добавляет новые до `MAX_QUESTIONS`.
- `lint`, `typecheck`, unit и интеграционные тесты зелёные.
