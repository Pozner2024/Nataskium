# Общий серверный код типов заданий: план, этап 1 (анаграмма и кроссворд)

> **Исполнителю:** REQUIRED SUB-SKILL: superpowers:executing-plans (или subagent-driven-development, если его выберет пользователь). Шаги отмечать галочками.

**Цель:** создание, чтение, изменение и удаление задания написаны один раз; анаграмма и кроссворд описывают только своё содержимое.

**Подход:** операции — в `shared/application`, работа с таблицей `quizzes` — в `shared/infrastructure`, маршруты кабинета — в `shared/presentation`. Папка типа передаёт туда схему, тексты ошибок и сборку ответа. Имена и параметры фабрик типа (`makeCreateCrossword({ crossword })` и т. д.) не меняются, поэтому `app.ts` и существующие тесты не трогаем.

**Стек:** Hono, Prisma 7, Zod 4, Vitest 5.

**Основание:** `docs/adr/0017-activity-type-contract.md`, шаг 2 («маршруты по типам остаются, но собираются из модуля»). Новый ADR не нужен. Отличие от ADR: пилот не «да/нет», а анаграмма и кроссворд. У «да/нет» ответ вложен в `{ trueFalse: … }`, а у этих двух форма ответа совпадает с большинством типов.

## Общие ограничения

- Адреса, коды и тексты ответов, схема БД, `packages/shared` и `apps/web` не меняются.
- Существующие тесты не переписывать и не удалять. Если тест упал, исправлять код.
- `shared` не импортирует `features`; слои проверяет правило `api/layer-imports`.
- Без `any`. Комментарии — только о неочевидной причине.
- Тексты ошибок: анаграмма — `Anagram activity not found`, кроссворд — `Crossword not found`; у обоих `Activity limit reached` (409) и `Unknown group` (400).
- Тесты, `code-reviewer`, коммит и удаление файлов — только с разрешения пользователя.
- `db-test` общий: интеграционные тесты не запускать параллельно с другим агентом.

**Одно намеренное изменение поведения.** Кроссворд сейчас проверяет сначала лимит заданий, потом раздел; анаграмма и большинство типов — наоборот. Общий порядок: раздел, потом лимит. Разница видна, только если нарушено и то и другое: вместо 409 придёт 400.

## На что смотреть при проверке

1. PATCH без `hiddenFromLibrary` не должен опубликовать скрытую копию — задача 1.
2. id анаграммы на маршруте кроссворда и наоборот: 404, строка не изменена — задача 1.
3. PATCH без `If-Match` — 428, с устаревшим — 412, данные целы — задача 1.
4. Совпал код входа — повтор с новым кодом; аккаунт удалён во время создания — 401 — задача 2.
5. В строке стиль, которого уже нет в каталоге: задание открывается со стилем по умолчанию — задача 3.

## Файлы

| Файл в `apps/api` | Что с ним |
|---|---|
| `src/shared/application/activityCrud.ts` | новый: типы хранилища и `activityErrors` |
| `src/shared/application/{create,get,update,delete}Activity.ts` | новые: по одной операции |
| `src/shared/infrastructure/activityRepository.ts` | новый |
| `src/shared/presentation/activityRouter.ts` | новый |
| `src/features/{anagram,crossword}/types.ts`, `index.ts` | сократить, экспорт прежний |
| `src/features/{anagram,crossword}/application/{anagram,crossword}UseCases.ts` | новые: привязка типа к общим операциям |
| `src/features/{anagram,crossword}/infrastructure/*Repository.ts` | сократить до описания типа |
| `src/features/{anagram,crossword}/presentation/*Routes.ts` | сократить до сборки ответа |
| `tests/integration/activityCrudRoutes.int.test.ts`, `tests/activityCrud.test.ts`, `tests/activityRepository.test.ts` | новые |

**Удалить (нужно согласие), всего 10 файлов:** в `anagram/application` и `crossword/application` — `create…`, `get…`, `update…`, `delete…`, `…Errors.ts`.

---

### Задача 1. Зафиксировать нынешнее поведение

**Файл:** создать `tests/integration/activityCrudRoutes.int.test.ts`.

Сейчас полного набора проверок кабинета у анаграммы и кроссворда нет: есть только общая проверка видимости. Тест пишется до правок и должен пройти на **старом** коде.

- [ ] **Шаг 1.** `describe.each` по таблице `{ kind, base, input, otherBase, notFound, responseKeys }` для `/api/anagram` и `/api/crossword`. Обвязка (`request`, `createTeacher`, `truncateAll`) — как в `trueFalseRoutes.int.test.ts`; содержимое — из `libraryVisibility.int.test.ts`. Проверки:
  - без токена все четыре маршрута — 401;
  - POST — 201, есть `ETag`, `Cache-Control: private, no-store`; `Object.keys(body).sort()` равно `responseKeys`; GET возвращает то же тело;
  - `responseKeys`, общие: `createdAt, customGradingScale, gradingScale, group, id, introTheme, joinCode, shareToken, showAnswers, timer, title, updatedAt`; анаграмма добавляет `items, shuffleQuestions`, кроссворд — `content`;
  - PATCH с верным `If-Match` — 200, без него — 428, с устаревшим — 412; после 428 и 412 название в БД прежнее;
  - создано с `hiddenFromLibrary: true`, PATCH без этого поля — в БД `isPublic === false`;
  - DELETE — 204, затем GET — 404, в БД `deletedAt !== null`;
  - 404 с текстом `notFound` на GET, PATCH и DELETE: невалидный id, несуществующий, чужой, id другого типа; строка владельца не изменена;
  - неизвестный раздел — 400 `Unknown group`; `MAX_ACTIVITIES_PER_TEACHER` заданий в базе — 409 `Activity limit reached`;
  - собственная шкала сохраняется и читается обратно; `customGradingScale: null` — в БД `NULL`.
- [ ] **Шаг 2.** `docker compose -f docker-compose.test.yml up -d --wait`, затем `npm run test:integration -w apps/api -- activityCrudRoutes`. Ожидается: всё проходит. Если нет, неверен тест, а не код.

### Задача 2. Общие операции

**Даёт** (`shared/application`):

```ts
export type StoredActivity<Input> = Input & {
  id: string; shareToken: string; joinCode: string; createdAt: Date; updatedAt: Date
}
export type ActivityGroupInput = { group: string; hiddenFromLibrary?: boolean }
export type CreateActivityOptions = { isPublic?: boolean; folderId?: string }
export type ActivityErrors = {
  notFound: () => AppError; limitReached: () => AppError; unknownGroup: () => AppError
}
export function activityErrors(texts: { notFound: string; limitReached: string }): ActivityErrors

export type ActivityRepository<Input, Stored = StoredActivity<Input>> // 7 методов нынешнего CrosswordRepository

makeCreateActivity<Input extends ActivityGroupInput, Stored>(deps: {
  repository: ActivityRepository<Input, Stored>; errors: ActivityErrors
  generateShareToken?: () => string; generateJoinCode?: (length: number) => string
}): (teacherId: string, input: Input, options?: CreateActivityOptions) => Promise<Stored>
makeGetActivity<Stored>(deps: { repository: { findOwned(id: string, teacherId: string): Promise<Stored | null> }; errors: ActivityErrors })
makeUpdateActivity<Input extends ActivityGroupInput, Stored>(deps: { repository: ActivityRepository<Input, Stored>; errors: ActivityErrors })
makeDeleteActivity(deps: { repository: { softDeleteOwned(id: string, teacherId: string): Promise<boolean> }; errors: ActivityErrors })
```

`Stored` — отдельный параметр: у сопоставления и «да/нет» в сохранённом типе нет `createdAt`.

- [ ] **Шаг 1.** `tests/activityCrud.test.ts` с поддельным хранилищем:
  - неизвестный раздел и достигнутый лимит вместе — 400, `create` не вызван;
  - `create` вернул `null`, потом запись — две попытки, коды и токены разные, длины кодов по `JOIN_CODE_LENGTH_SCHEDULE`;
  - `create` всегда `null` — `Could not generate a unique share token or join code`;
  - `referenceMissing` и раздел есть — 401; `referenceMissing` и раздел исчез — 400;
  - `isPublic`: по умолчанию `true`; при `hiddenFromLibrary: true` — `false`; `options.isPublic` важнее; `folderId` доходит до `create`;
  - изменение: `null` и задание есть, передана ревизия — 412; `null` и задания нет — 404.
- [ ] **Шаг 2.** `npm test -w apps/api -- activityCrud`. Ожидается: падает, модуля нет.
- [ ] **Шаг 3.** Написать четыре операции, перенеся код анаграммы; `updateActivity` использует `requireActivityUpdate`. Повторить тест: проходит.
- [ ] **Шаг 4.** Создать `anagramUseCases.ts` и `crosswordUseCases.ts`: `makeCreate/Get/Update/Delete…` с **прежними** параметрами и экспорт `anagramErrors`, `crosswordErrors`. Внимание: `makeGetCrossword(repo)` принимает хранилище напрямую, `makeGetAnagram({ anagram })` — объектом. Типы `CreateAnagramOptions` и `CreateCrosswordOptions` оставить псевдонимами `CreateActivityOptions`.
- [ ] **Шаг 5.** Перевести на них `types.ts`, `index.ts` и маршруты, удалить 10 файлов.
- [ ] **Шаг 6.** `npm run typecheck && npm run lint && npm test -w apps/api`. Ожидается: без ошибок, существующие тесты не изменены.

### Задача 3. Общее хранилище

**Даёт** (`shared/infrastructure/activityRepository.ts`):

```ts
export type ActivityRow // строка Quiz: поля нынешнего ANAGRAM_SELECT
export type ActivityStorage<Input> = {
  type: ActivityKind
  label: string // для внутренней ошибки «Stored <label> <id> does not match the <label> schema»
  inputSchema: z.ZodType<Input>
  contentFromRow: (row: ActivityRow) => Record<string, unknown>
  contentToColumns: (input: Input) => { questions: Prisma.InputJsonValue; shuffleQuestions?: boolean }
}
makeActivityRepository<Input extends ActivitySettings>(
  prisma: Prisma.TransactionClient, storage: ActivityStorage<Input>,
): ActivityRepository<Input>
```

`ActivitySettings` — `z.infer<typeof quizBaseSettingsSchema>`.

| Тип | `contentFromRow` | `contentToColumns` |
|---|---|---|
| анаграмма | `{ shuffleQuestions, items: questions }` | `{ shuffleQuestions, questions: items }` |
| кроссворд | `{ content: questions }` | `{ questions: content }` |

Схемы строгие: `shuffleQuestions` нельзя передавать кроссворду, иначе чтение любого кроссворда даст 500.

- [ ] **Шаг 1.** `tests/activityRepository.test.ts` с поддельным Prisma:
  - `introTheme: 'removed-theme'` читается как `DEFAULT_INTRO_THEME_KEY`;
  - `questions` не по схеме — ошибка с `label` и id, без содержимого задания;
  - `findOwned`, `updateOwned`, `softDeleteOwned`, `findByShareToken` передают в `where` свой `type` и `deletedAt: null`, первые три — ещё и `teacherId`;
  - P2002 при создании — `null`, P2003 — `'referenceMissing'`, другая ошибка пробрасывается.
- [ ] **Шаг 2.** Запустить: падает. Написать `makeActivityRepository` по коду `anagramRepository.ts`, запустить: проходит.
- [ ] **Шаг 3.** Свести `makeAnagramRepository(prisma)` и `makeCrosswordRepository(prisma)` к вызову с описанием из таблицы.
- [ ] **Шаг 4.** `npm run typecheck && npm test -w apps/api`, затем интеграционные `activityCrudRoutes`, `libraryVisibility`, `templateSwitch`. Ожидается: проходят.

### Задача 4. Общие маршруты

**Даёт** (`shared/presentation/activityRouter.ts`):

```ts
export type ActivityRouterAccess = {
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}
makeActivityRouter<Input, Stored extends { id: string; updatedAt: Date }>(deps: ActivityRouterAccess & {
  get: (teacherId: string, id: string) => Promise<Stored>
  create: (teacherId: string, input: Input) => Promise<Stored>
  update: (teacherId: string, id: string, input: Input, expectedRevision?: Date) => Promise<Stored>
  remove: (teacherId: string, id: string) => Promise<void>
  inputSchema: z.ZodType<Input>
  notFound: () => AppError
  toResponse: (activity: Stored) => object
}): Hono
activityResponseBase(activity: StoredActivity<ActivitySettings>) // 12 общих полей и hiddenFromLibrary, только если true
```

- [ ] **Шаг 1.** Перенести маршруты анаграммы. Порядок сохранить: `requireAuth` → лимитер → id (404) → тело (400) → `If-Match` (428/412).
- [ ] **Шаг 2.** `makeAnagramRouter` и `makeCrosswordRouter` сохраняют имена параметров. `toAnagramResponse` и `toCrosswordResponse` имеют явный тип ответа и перечисляют поля содержимого поимённо, без `...activity`: иначе наружу попадут служебные поля.
- [ ] **Шаг 3.** `npm run typecheck && npm run lint`, затем `activityCrudRoutes`: проходит без правок теста.

### Задача 5. Итог этапа

- [ ] **Шаг 1.** Полностью: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration -w apps/api`, `npm audit`.
- [ ] **Шаг 2.** `git diff --stat`: в `app.ts`, `packages/shared`, `apps/web` и существующих тестах изменений нет.
- [ ] **Шаг 3.** В `docs/architecture.md` (раздел о бэкенде) описать, где общий код и что пишет новый тип; дополнить «Чек-лист: как добавить новый тип игры».
- [ ] **Шаг 4.** `code-reviewer`; critical и high исправить.
- [ ] **Шаг 5.** Показать пользователю результат и число строк до и после. **Остановиться:** остальные типы — только после согласия. Коммит `Feat: share activity CRUD between anagram and crossword` — по просьбе.

## Дальше

Этап 1 сделан (`81f742a`). Этап 2 сделан тем же способом: сначала проверки на старом коде, потом перенос; удалены 25 файлов в `application` пяти типов (`2d38b8e`). Этап 3 сделан: сначала `activityImages.int.test.ts` на старом коде, потом перенос; удалены 30 файлов (`1dc88e3`). Этап 4 сделан: удалены 5 файлов `combo`; `comboImages.ts` остался — его проверяет существующий тест.

| Этап | Типы | Чем отличаются |
|---|---|---|
| 2 | поиск слов, группы, пропуски, сопоставление, «да/нет» | у двух последних ответ вложен (`{ matching }`, `{ trueFalse }`) и нет `createdAt` |
| 3 | «Открой пары», порядок, краткий ответ, буквы, пазл | картинки в одной транзакции с заданием; у «Открой пары» и пазла нет собственной шкалы; у пазла картинка обязательна; у букв перемешивание зависит от формата |
| 4 | комбинированный тест | картинки в разных блоках, отдельная схема записи |

**Из ревью этапа 1, учесть в этапе 3:**
- собственную шкалу вынести в подключаемую часть: у «Открой пары» и пазла её нет, а схемы строгие;
- картинки: занятый код откатывает транзакцию исключением, файлы удаляются после неё, `collectImageIds` и проверка «хранилище недоступно» идут до проверки раздела;
- отдельной задачей распространить правило `api/layer-imports` на слои внутри `shared`.

Викторину не переносим: в её папке ещё список, корзина, папки и смена шаблона.

**Не входит в план:** сокращение `app.ts` и старый перебор типов в `getPlayActivity.ts`. На переборе держатся существующие тесты, поэтому его удаление требует отдельного согласия на их правку.

## Ожидаемый объём

Два типа сейчас — 681 строка. После этапа 1 выигрыша почти не будет: около 250 строк в типах и около 300 общих. Он появится на этапах 2–4: примерно 5200 строк сократятся до 2300–2700. Это оценка, точные числа даст этап 1.
