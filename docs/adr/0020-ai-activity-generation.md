# ADR-0020: ИИ-генерация заданий через OpenAI-совместимый провайдер

**Статус:** Принято
**Дата:** 2026-12-03

## Контекст

Учителям нужно быстро создавать черновики заданий по теме или готовому тексту — как с нуля (со страницы `/teacher/ai`), так и внутри редактора задания. Проект интернациональный (`ru`, `en`, `de`, `fr`), деплоится на обычный VPS без GPU, бюджет на ИИ-запросы должен быть жёстко ограничен, а выбор конкретного облачного провайдера (Alibaba Cloud Model Studio / Qwen, OpenRouter, OpenAI, Gemini) должен меняться без переписывания кода.

## Решение

1. **Универсальный порт `AiProvider` без сторонних SDK.**
   В `apps/api/src/shared/infrastructure/aiProvider.ts` введён порт `AiProvider` и реализация `makeOpenAiCompatibleProvider` на встроенном `fetch` с `AbortSignal.timeout`. Провайдер настраивается тремя переменными окружения (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` + опциональный `AI_TIMEOUT_MS`). В dev можно подключать локальный LM Studio (`qwen3-14b-mlx`), в production — Alibaba DashScope (international) или OpenRouter (`https://` обязателен в `production`). Если переменные не заданы, `createAiProvider` возвращает `null`, а маршрут отвечает `503`. Новые npm-зависимости не добавляются.

2. **Общий расширяемый контракт `POST /api/ai/generate`, реализация v1 — викторина (`quiz`).**
   В `packages/shared/schemas/ai.ts` определены `aiGenerateInputSchema` и `aiGenerateResponseSchema` как `discriminatedUnion` по `kind` сразу для всех 4 типов заданий. В первой версии реализована генерация `quiz` (`1..20` вопросов за один запрос, по умолчанию `10`), остальные типы возвращают `501 Not Implemented` с возвратом дневной квоты.

3. **Защита от prompt injection и строгая валидация ответа.**
   Пользовательский текст передаётся в `user`-сообщении внутри `<teacher_topic>...</teacher_topic>`. Парсер `parseQuizOutput` вырезает блоки `<think>...</think>` (актуально для Qwen3) и markdown-ограды, извлекает JSON и проверяет его `aiQuizResponseSchema` (длины, запрет контрольных/bidi-символов, наличие верного и неверного вариантов). При битом ответе выполняется одна повторная попытка с пониженной `temperature`, затем `502`. Промпт, ответ модели и `AI_API_KEY` не логируются.

4. **Лимиты и защита бюджета (in-memory, 1 реплика API).**
   Маршрут защищён `requireAuth` (только авторизованный учитель). Лимиты (`AI_LIMITS`): `3/мин` и `20/сутки` на учителя, `200/сутки` глобальный потолок бюджета сервера, `1` одновременный запрос на учителя (`4` всего). При сбоях `501`/`503` дневная квота возвращается через `release()`.

5. **Интеграция на фронтенде строго по ФСД.**
   `AiActivityForm` (`/teacher/ai`) и `AiInlineGenerator` (внутри редакторов) принимают `runAuthorized` пропом и отдают результат через `@generated` emit. На `/teacher/ai` сгенерированный черновик кладётся в `useQuizEditorStore` (`applyGeneratedDraft`) с переходом на `/teacher/quiz/new`; в `QuizEditor` `applyInlineGenerated` заменяет единственный пустой стартовый вопрос либо дописывает новые в конец до `MAX_QUESTIONS`.

## Последствия

- Смена провайдера или модели (LM Studio ↔ Alibaba DashScope ↔ OpenRouter ↔ Gemini) требует только правки `.env` и перезапуска `api`.
- Нет новых зависимостей и рисков `npm audit`, нет миграций БД.
- In-memory счётчики дневного бюджета сбрасываются при перезапуске контейнера `api` (приемлемо для v1, как и для лимитов Resend).
- Добавление генерации для `matching`, `truefalse` и `fillblanks` потребует только prompt/parser и ветку в `generateActivity` + обработчик `@generated` в соответствующем редакторе.
