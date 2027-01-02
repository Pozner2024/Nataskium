# Nataskium — Архитектура проекта

**Версия:** 0.1
**Дата:** 2026-10-19

---

## Обзор

Nataskium — интернациональная платформа, на которой учителя создают интерактивные задания. В оцениваемых типах учитель решает, показывать ли учащемуся оценку, и выбирает встроенную или собственную шкалу. Отдельные прохождения не хранятся; по поддерживаемым заданиям учителю доступны [сводные счётчики](#результаты-учащихся). Маскот платформы — робот **Нат**.

Проект использует **Feature-Sliced Design (ФСД)** для структурирования фронтенда.

**Правило импортов:** только сверху вниз — `pages` → `widgets` → `features` → `entities` → `shared`. Импорт снизу вверх запрещён. Deep imports запрещены — всегда через `index.ts`.

---

## Стек технологий

| Слой        | Технология                              |
| ----------- | --------------------------------------- |
| Frontend    | Nuxt 4 (Vue 3, SSR) + Pinia + TS + SCSS |
| Backend     | Hono + TypeScript + Node.js             |
| БД          | PostgreSQL + Prisma ORM                 |
| Shared      | npm workspaces + Zod + TS               |
| Auth        | JWT + Google OAuth                      |
| Изображения | Яндекс Object Storage (S3)              |
| Платежи     | PayPal REST API                         |
| Рассылка    | Resend                                  |
| Тесты       | Vitest + Playwright                     |
| Deploy      | VPS + Docker Compose                    |

---

## Структура проекта

```
Nataskium/
├── apps/
│   ├── api/              ← Hono backend
│   │   ├── src/
│   │   │   ├── features/ ← бизнес-логика (auth, assignments, grading-scales, play, etc)
│   │   │   ├── shared/   ← общие слои (errors, middleware, utils, infrastructure)
│   │   │   └── app.ts    ← composition root (инжекция зависимостей)
│   │   ├── prisma/       ← ORM, миграции, schema
│   │   └── tests/
│   │
│   └── web/              ← Nuxt 4 frontend (SSR)
│       ├── app/             ← слой Nuxt (вне ФСД)
│       │   ├── pages/       ← file-based роутинг, тонкие файлы-адреса
│       │   ├── layouts/     ← макеты страниц
│       │   ├── app.vue      ← корень приложения
│       │   └── error.vue    ← страница ошибок (404 / 5xx)
│       ├── src/             ← слои ФСД (алиас `@`)
│       │   ├── pages/       ← страницы ФСД ({Name}Page.vue)
│       │   ├── widgets/     ← самодостаточные блоки с логикой
│       │   ├── features/    ← действия пользователя
│       │   ├── entities/    ← бизнес-сущности
│       │   └── shared/      ← UI-примитивы, утилиты, Нат
│       ├── nuxt.config.ts   ← конфиг (routeRules: SSR/CSR)
│       └── tests/
│           └── e2e/         ← Playwright тесты
│
├── packages/
│   └── shared/           ← npm workspace
│       ├── schemas/      ← Zod валидация
│       ├── grading/      ← расчёт оценки по шкале (общий для api и web)
│       ├── library/      ← slug библиотечных викторин
│       ├── locales/      ← языки интерфейса (SUPPORTED_LOCALES)
│       └── routes/       ← пути страниц (auth, teacher, library)
│
├── docs/                 ← документация
└── package.json          ← npm workspaces
```

---

## ФРОНТЕНД: ФСД слои

### Рендеринг (Nuxt SSR)

Рендеринг — это то, **где собирается страница**: на сервере или в браузере.

- **SSR (Server-Side Rendering)** — сервер собирает готовую страницу с текстом и отдаёт её браузеру. Человек и Google сразу видят содержимое → страница хорошо находится в поиске
- **CSR (Client-Side Rendering)** — сервер отдаёт почти пустую страницу и программу, браузер сам собирает экран и подгружает данные. Подходит для закрытых и интерактивных экранов, которые Google всё равно не индексирует

Гибридная стратегия (часть адресов SSR, часть CSR) через `routeRules` в `nuxt.config.ts`:

- **SSR** — публичные страницы (лендинг, страницы типов игр `/games/*`, юридические страницы) ради SEO
- **CSR (`ssr: false`)** — приватные и интерактивные: `/auth/**` (вход, регистрация, ссылки из писем), `/teacher` и `/teacher/**` (кабинет учителя), `/library` и `/library/**` (публичная библиотека — CSR по ADR-0007) и `/play/**` (страница задания: при открытии по ссылке язык выбирается по `navigator.languages`, выбор переключателем языка не перебивается)
  - Страница задания до загрузки скриптов показывает каркас: его добавляет в HTML `apps/web/server/plugins/playSkeleton.ts`, Nuxt убирает блок сам. Дальше тот же каркас рисует `PlayPage.vue`

Пути перечислены в `CLIENT_ONLY_PATHS` в `nuxt.config.ts`; правило ставится для каждого языкового префикса (`/auth/**`, `/en/auth/**`, `/de/auth/**`, …):

```ts
const CLIENT_ONLY_PATHS = ['/auth/**', '/teacher', '/teacher/**', '/play/**', '/library', '/library/**']
```

`**` — всё, что после адреса (`/teacher/create`, `/teacher/library`, `/teacher/settings`). Сам `/teacher` указан отдельно. Доступ к кабинету — middleware `teacher-auth` (без сессии — на вход с `?next=`), со страниц входа и регистрации вошедшего уводит `guest-only`. Это только навигация: данные защищает API.

### Роутинг: `app/pages` + `src/pages`

Роутинг — правило «какой адрес открывает какую страницу». В Nuxt он строится **по файлам**: `app/pages/assignments.vue` автоматически становится адресом `/assignments`. У ФСД тоже есть слой `pages`, поэтому папок две, с разными задачами:

| Папка        | Что делает                                                  | Пример                      |
| ------------ | ----------------------------------------------------------- | --------------------------- |
| `app/pages/` | только **адрес**: «на `/assignments` показать эту страницу» | `assignments.vue`, 3–4 строки |
| `src/pages/` | сама **страница** ФСД, собранная из виджетов                | `AssignmentsPage.vue`       |

Весь настоящий код живёт в `src/` по правилам ФСД, а `app/pages/` — «таблица адресов». Так же устроен NatsDoll (`app/pages/cart.vue` → `src/pages/CartPage.vue`).

Файл в `app/pages/` тонкий: импорт страницы из `src/pages` + `definePageMeta` (имя адреса для ссылок), без логики:

```vue
<template>
  <AssignmentsPage />
</template>

<script setup lang="ts">
import AssignmentsPage from '@/pages/AssignmentsPage.vue'

definePageMeta({ name: 'assignments' })
</script>
```

Папки `app/components/` нет — автоимпорт компонентов Nuxt не используется, все компоненты импортируются явно.

### Слои (сверху вниз)

| Слой       | Назначение                                                    | Примеры                                   |
| ---------- | ------------------------------------------------------------- | ----------------------------------------- |
| `pages`    | Страницы ФСД в `src/pages/`, собирают виджеты                 | AssignmentsPage, PlayPage                 |
| `widgets`  | Самодостаточные блоки со своей логикой и состоянием           | QuestionEditor, GameStage, ResultScreen   |
| `features` | Действия пользователя (бизнес-операции)                       | CreateAssignment, JoinByLink, SubmitAnswer, ChooseScale |
| `entities` | Бизнес-сущности                                               | Assignment, Question, GradingScale, Teacher |
| `shared`   | UI-примитивы без бизнес-логики, утилиты, персонаж Нат         | AppButton, AppLogo, NatRobot              |

### Структура слайса (widgets / features / entities)

```
{layer}/{sliceName}/
├── {SliceName}.vue             главный компонент
├── components/                 (опционально) если подкомпонентов 2+
│   └── SubComponent.vue
├── use{SliceName}.ts           (опционально) composable с логикой
├── {sliceName}Api.ts           (опционально) HTTP запросы
├── store.ts                    (опционально) Pinia store
├── types.ts                    (опционально) если тип используется в 2+ файлах
├── {sliceName}.test.ts         unit-тесты рядом с кодом
└── index.ts                    ОБЯЗАТЕЛЕН — публичный API
```

### Структура shared (фронтенд)

```
shared/
├── ui/              Vue компоненты-примитивы (AppButton, AppLogo, etc)
├── nat/             Нат — NatFigure, NatRobot, сцены, общая физика
├── lib/             утилиты и helpers
├── api/             базовый HTTP-клиент
├── config/          константы, env
└── index.ts         экспортирует публичный API
```

### Тесты

Unit-тесты живут **рядом с компонентом** в том же слайсе:

```
widgets/result-screen/
├── ResultScreen.vue
├── ResultScreen.test.ts   ← рядом
└── index.ts
```

E2e-тесты (Playwright) — в `tests/e2e/`, так как тестируют приложение целиком.

### Правильные и неправильные импорты

```typescript
// ✓ ПРАВИЛЬНО — через index.ts, направление сверху вниз
import { ResultScreen } from '@/widgets/result-screen'
import { GradingScale } from '@/entities/grading-scale'
import { AppButton } from '@/shared'

// ✗ ЗАПРЕЩЕНО — deep imports
import ResultScreen from '@/widgets/result-screen/ResultScreen.vue'
import { assignmentApi } from '@/entities/assignment/assignmentApi'

// ✗ ЗАПРЕЩЕНО — импорт снизу вверх
import { GameStage } from '@/widgets/game-stage'  // из entities
```

ESLint правило `no-restricted-imports` проверяет и запрещает deep imports.

### Где используется Pinia store

**Store обязателен в:**

- `auth/` — сессия учителя
- `widgets/{format}-editor/` — состояние редактора для каждого из 14 форматов заданий (`quiz`, `matching`, `true-false`, `fill-blanks`, `group-sort`, `anagram`, `flip-pairs`, `crossword`, `word-search`, `rank-order`, `short-answer`, `missing-letters`, `puzzle`, `combo`)
- `widgets/{format}-play/` — прогресс учащегося в игре для каждого игрового формата (кроме `puzzle-play`, где состояние локально в компоненте)
- `my-activities/` и `teacher-sidebar/` — списки заданий и папок учителя в кабинете

**Store опционален в:**

- презентационных виджетах и одноразовых диалогах

### Слайсы заданий

- `pages/PlayPage` загружает задание через `playApi.get` и лениво (через динамический `import()`) выбирает виджет игры по `type`. Начальный ответ передаётся в виджет; повторную загрузку после ошибки обрабатывает `PlayPage`.
- `widgets/{format}-editor` и `widgets/{format}-play` — пары «редактор / игра» для всех 14 форматов из `ACTIVITY_KINDS`
- `features/play-session` — общий таймер игры (`PlayTimer`, `usePlayTimer`, `usePlayStoreTimer`, `formatClock`), экран паузы и звуки. В «Расставь по порядку» звука выбора нет: о перестановке карточки игра сообщает через `usePlayerMove`, и бабочка стиля «Бабочка» отвечает взмахом
- `features/play-core` — общий ход прохождения для store игр, без компонентов Vue:
  - `usePlaySession` — загрузка, проверка ответа, итог, повтор, конец времени, пауза. Store передаёт только своё: `apply`, `resetGame`, `finish`, `showResult`;
  - `usePlaySteps` — переход по вопросам и просмотр отвеченных (`quiz`, `true-false`, `short-answer`, `missing-letters`, `combo`);
  - `usePlayLoader` и `usePlayClock` — загрузка и часы для игр со своим ходом (`crossword`, `word-search`, `rank-order`, `flip-pairs`)
- `features/pointer-drag` — перетаскивание плиток (`matching`, `fill-blanks`, `group-sort`, `anagram`): игра описывает только цели. У пазла своё перетаскивание
- `features/activity-settings` — общая форма настроек задания (раздел, «показывать ответы», видимость в библиотеке, шкала, таймер, тема входа)
- `features/take-library-quiz` — «Взять себе» из библиотеки; `takenEditPath` открывает редактор копии по `type` из ответа
- `entities/quiz` — API викторины и общий запрос задания `playApi.get` для разных типов; `usePlayLocaleRedirect` и `pickPlayLocale` выбирают язык по настройкам браузера
- `entities/{format}` — API конкретного формата в кабинете и на странице задания (`matching`, `true-false`, `fill-blanks`, `group-sort`, `anagram`, `flip-pairs`, `crossword`, `word-search`, `rank-order`, `short-answer`, `missing-letters`, `puzzle`, `combo`)

### Типы игр (каталог, страница типа, чек-лист)

- **Каталог:** `ACTIVITY_KINDS` в `packages/shared/schemas/activity.ts` задаёт 14 типов и порядок показа — `quiz`, `matching`, `truefalse`, `fillblanks`, `groupsort`, `anagram`, `flippairs`, `crossword`, `wordsearch`, `rankorder`, `shortanswer`, `missingletters`, `puzzle`, `combo`.
- **Адреса** (`packages/shared/routes`): `GAME_TYPE_SLUGS` сопоставляет ключи и адреса типов (например, `truefalse` → `true-false`). `gameTypePath(kind)` строит `/games/<slug>`, `parseGameTypeSlug(slug)` возвращает ключ или `null`, `newActivityPath(kind)` строит адрес редактора.
- **`entities/activity`:** `GameTypePreview` — схема игры в стиле B, `GameTypeCard` — карточка типа; в режиме кнопки её использует `ActivityTypePicker` при выборе типа у учителя. `ActivityType` = `ActivityKind` из shared
- **Страница `/games/<slug>`:** тонкий файл `app/pages/games/[slug].vue` → `src/pages/GameTypePage.vue`. Неизвестный slug отдаёт настоящий HTTP 404 (`parseGameTypeSlug` возвращает `null`)
- **Библиотека по типу:** `LibraryBrowser` получает пропс `type`, список идёт с параметром `?type=` (`GET /api/library`, значения — из `ACTIVITY_KINDS`). Для продолжения клиент передаёт `nextCursor` из ответа как `cursor` с теми же фильтрами (`group`, `type`, `q`). `nextCursor: null` означает конец списка. Для прежних клиентов сохраняется `page` (1–200) и `hasNext`; `cursor` можно передать без `page` или с `page=1`. Порядок: время создания и публичный номер по убыванию.
- **Блок на главной:** `widgets/game-types` (`GameTypes.vue`) — карточки-ссылки на `/games/<slug>` для всех типов каталога, после `HowToStart`
- **Переводы:** названия и пояснения типов — в разделе `gameTypes.<kind>` (`name`, `description`) во всех четырёх локалях; старый `teacher.activityTypes` не используется

**Чек-лист: как добавить новый тип игры**

1. Ключ в `ACTIVITY_KINDS` и CHECK-ограничение типа в миграции Prisma
2. Slug в `GAME_TYPE_SLUGS`
3. Адрес редактора в `newActivityPath` (`teacherPages.ts`)
4. Переводы `gameTypes.<kind>` × 4 локали: `name`, `description`
5. Рисунок в `GameTypePreview`
6. Сервер: папка типа в `features/` на общем коде (образец — `crossword`, с картинками — `rankOrder`) и строки в `app.ts`
7. Редактор (виджет редактора и страница кабинета)
8. Игра (виджет игры) и её ветка в `PlayPage`
9. Ветка в `takenEditPath` (редактор копии из библиотеки)
10. Ветка в превью `toActivityThumbnail`

### CSS и стили

Стили пишутся в `<style scoped lang="scss">` компонента, используется **BEM нотация**.
Глобальные стили — в `src/assets/styles/`:

```
assets/styles/
├── breakpoints.module.scss ← миксины tablet / desktop
├── mixins.scss             ← текст, заголовок секции, поверхность карточки (card-surface), секция, пункт списка, зоны платы (board-zones)
└── global.scss             ← CSS-переменные в :root (цвета бренда, шрифты, z-index, layout), сброс и базовые стили
```

Эффект платы за курсором рисует `shared/ui/PcbGlow.vue`; миксин `board-zones` отдаёт ему зоны через CSS-переменную `--pcb-zones`.

**Бренд:** цвета — из `docs/brand-colors.md`; шрифты — **Unbounded** (только короткие заголовки: логотип, таймер, оценка) и **Onest** (весь остальной текст, вопросы, варианты ответов).

**Правила CSS:**

- Цвета с прозрачностью — `rgb(r g b / alpha)`, никогда `rgba(r, g, b, alpha)`
- Статичные цвета — hex (`#4573F4`), прозрачные — через CSS-переменные с каналами (`rgb(var(--brand-blue) / 0.2)`)
- Адаптив — только миксины `@include tablet` / `@include desktop`
- Z-index — каскадом через `calc()`:

```scss
--z-stage: 0;
--z-stage-overlay: calc(var(--z-stage) + 1);
--z-header: 10;
--z-modal: calc(var(--z-header) + 1);
```

---

## БЭКЕНД: Clean Architecture (упрощённая)

### Структура фичи — 3 слоя

```
features/{featureName}/
├── application/                    бизнес-логика (use-cases)
│   ├── createQuiz.ts
│   ├── checkAnswer.ts
│   └── getPlayQuiz.ts
├── infrastructure/                 работа с БД (репозитории)
│   └── {featureName}Repository.ts
├── presentation/                   HTTP маршруты (Hono)
│   └── {featureName}Routes.ts
└── index.ts                        публичный API
```

### Application слой

Содержит бизнес-логику в виде use-cases. Один файл = одна операция. Use-case — **фабрика** `make…`, которая принимает зависимости и возвращает функцию операции:

```typescript
// features/play/application/checkAnswer.ts
export function makeCheckAnswer(deps: { quizzes: PlayQuizSource }) {
  return async function checkAnswer(shareToken: string, input: PlayCheckInput): Promise<PlayCheckResponse> {
    const quiz = await loadPlayableQuiz(deps.quizzes, shareToken);
    // Ответы скрыты учителем: маршрут для ученика не существует
    if (!quiz.showAnswers) throw playQuizNotFound();
    if (input.version !== quizVersion(quiz)) throw playVersionConflict();

    const question = quiz.questions[input.questionIndex];
    if (question === undefined) throw playInvalid("Question index out of range");
    assertSelectionFits(question, input.selected);
    return { correct: correctIndexes(question) };
  };
}
```

**Правила:**

- Один файл на одну операцию (не один большой сервис)
- Получает репозиторий и другие зависимости через `make…`-фабрику (инжекция зависимостей)
- Работает с Prisma-моделями напрямую
- Не зависит от Hono или других фреймворков

### Infrastructure слой

Работает с БД через Prisma. Репозиторий — **фабрика** `make…Repository(prisma)`, возвращающая объект с методами (тип описан в `types.ts`):

```typescript
// features/quizzes/infrastructure/quizRepository.ts
export function makeQuizRepository(prisma: PrismaClient): QuizRepository {
  return {
    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, deletedAt: null }, select: QUIZ_SELECT });
      return row === null ? null : toStoredQuiz(row);
    },
  };
}
```

### Presentation слой

HTTP маршруты и обработчики Hono:

```typescript
// features/play/presentation/playRoutes.ts
export function makePlayRouter(deps: PlayRouterDeps) {
  const router = new Hono();
  router.post("/:shareToken/check", deps.limiters.check.middleware(deps.clientIp), async (c) => {
    const input = await readJsonBody(c, playCheckInputSchema);
    return c.json(await deps.checkAnswer(c.req.param("shareToken"), input));
  });
  return router;
}
```

### Инжекция зависимостей (composition root)

`app.ts` — единственный файл, который импортирует и application, и infrastructure:

```typescript
// apps/api/src/app.ts
import { makeQuizRepository } from "./features/quizzes";
import { makeCheckAnswer, makePlayRouter, PLAY_ROUTES_BASE_PATH } from "./features/play";

export function createApp() {
  const app = new Hono();
  // ...глобальные middleware и onError...

  const quizzes = makeQuizRepository(prisma);
  app.route(PLAY_ROUTES_BASE_PATH, makePlayRouter({ checkAnswer: makeCheckAnswer({ quizzes }) /* ...прочие зависимости */ }));

  return app;
}
```

### Структура shared (бэкенд)

```
shared/
├── errors/                кастомные ошибки
├── application/           общие операции с заданиями, разбор и копирование
├── infrastructure/        Prisma client и общее хранилище заданий
├── middleware/            Hono middleware
├── presentation/          общие маршруты кабинета
└── utils/                 помощники
```

**Общий код типов заданий** ([ADR-0017](adr/0017-activity-type-contract.md), шаг 2). Создание, чтение, изменение и удаление написаны один раз:

- `shared/application` — `makeCreateActivity`, `makeGetActivity`, `makeUpdateActivity`, `makeDeleteActivity`, `activityErrors`; для типов с картинками — `makeCreateImageActivity` и `makeUpdateImageActivity`: картинки привязываются в одной транзакции с заданием, файлы убранных удаляются после неё
- `shared/infrastructure` — `makeActivityRepository(prisma, storage)`
- `shared/presentation` — `makeActivityRouter`, `activityResponseBase` и `activityResponseSettings` (то же без `createdAt`: для `matchings` и `trueFalse`), `activityResponseUngraded` (без собственной шкалы: для `flipPairs` и `puzzle`)

Папка типа описывает только своё: `ActivityStorage` (схема и перевод содержимого в колонки и обратно), тексты ошибок и сборку ответа. Поля содержимого в ответе перечисляются поимённо. Так устроены все типы без картинок: `anagram`, `crossword`, `wordSearch`, `groupSort`, `fillBlanks`, `matchings`, `trueFalse`. Новый тип без картинок делать по образцу `crossword`. С картинками — `flipPairs`, `rankOrder`, `shortAnswer`, `missingLetters`, `puzzle`, `combo`; образец — `rankOrder`. У `combo` сбор картинок из разных блоков вынесен в `comboImages.ts`. У типов без оценки в `ActivityStorage` стоит `ungraded`. Со своим кодом осталась только викторина (`quiz`): в её папке ещё список, корзина, папки и смена шаблона. История переноса — в `.claude/plans/activity-shared-crud.md`.

### Тесты (бэкенд)

- **Unit** — `npm run test` в `apps/api`, без Docker: интеграционные тесты исключены в `vitest.config.ts`
- **Интеграционные** (`tests/integration/*.int.test.ts`) — на настоящем PostgreSQL в отдельном контейнере, dev-БД они не трогают:

```bash
cp .env.test.example .env.test                    # один раз; креды не секретные
docker compose -f docker-compose.test.yml up -d   # db-test: 127.0.0.1:5433, данные в tmpfs
npm run test:integration -w @nataskium/api        # migrate deploy, затем тесты
```

Раннер отказывается работать, если адрес не указывает на локальную базу с суффиксом `_test` на порту 5433; очистка таблиц (`TRUNCATE`) сама проверяет имя базы.

### Локальный запуск (Docker)

- После смены зависимостей (`package-lock.json`) — `docker compose up -d --build -V`: `-V` пересоздаёт анонимный том `/app/node_modules`, иначе контейнер останется со старыми пакетами
- Контейнер `api` при старте только генерирует Prisma Client; миграции применяются отдельно командой Prisma (`prisma migrate`)
- Миграции: разработка — `npm run db:migrate -w apps/api` (`prisma migrate dev`), сервер — `npm run db:deploy -w apps/api` (`prisma migrate deploy`)
- Конфиг Prisma — `apps/api/prisma7.config.ts` (нестандартное имя, поэтому команды передают `--config`)

### Проверки выпуска

- В production API стартует после мигратора. `/health` показывает, жив ли процесс. `/ready` дополнительно проверяет доступность полей очереди изображений, бюджетов ИИ, доставки писем, статистики и двух активных триггеров. При ошибке возвращает 503 без подробностей БД. История миграций доступна только мигратору.
- При каждой отправке GitHub запускает быстрые проверки (`checks.yml`): линтер, типы, модульные и интеграционные тесты, аудит зависимостей. Тесты в браузере (сами собирают сайт и открывают его на порту 3100) и сборка рабочей версии с HTTPS-проверкой — в `full-checks.yml`, запуск вручную; обязательны перед выкладкой сайта.
- CI запускает `node scripts/audit-dependencies.mts`. Для исключений уровня high сверяются уведомления GHSA, версии и цепочки зависимостей. Новые high, любые critical, ошибка npm или некорректный отчёт останавливают проверку. Moderate выводятся в журнал.
- При сборке API `scripts/api-runtime.mts` копирует из установленного дерева только пакеты, достижимые из зависимостей `apps/api`: `npm ci --workspace` ставит и лишнее (Prisma CLI, vite, esbuild). Dockerfile проверяет загрузку нативных модулей и отсутствие каталогов пакетов `effect`, `tar`, `esbuild` в рабочих образах. CLI Prisma остаётся в миграторе.

---

## npm Workspaces и Shared пакет

```
packages/shared/
├── schemas/               Zod-схемы валидации
├── grading/               чистые функции расчёта процента и оценки
├── library/               slug библиотечных викторин
├── locales/               языки интерфейса (SUPPORTED_LOCALES)
└── routes/                пути страниц (auth, teacher, library)
```

Расчёт оценки живёт в `packages/shared/grading`, чтобы бэкенд и фронтенд (превью шкалы в редакторе) считали одинаково.

---

## Ключевые решения

Новые решения записываются ADR в `docs/adr/`; этот раздел постепенно переносится туда.

### Пользователи и доступ

- **Учитель** — единственный пользователь с аккаунтом (email + пароль или Google OAuth)
- **Ученик** — без аккаунта и без регистрации: открывает задание по ссылке
- **Ссылка** содержит случайный `shareToken` задания (не последовательный id), чтобы ссылки нельзя было подобрать

### Аутентификация

- **Маршруты:** `/api/auth/*` (`register`, `verify-email`, `login`, `refresh`, `logout`, `logout-all`, `me`, `forgot-password`, `reset-password`, `change-password`, `delete-account`, `google/*`). Hono монтирует их под `/api`, Caddy префикс не срезает, в dev Nuxt проксирует `/api` на API (`nitro.devProxy`) — пути одинаковы везде
- **Регистрация:** учитель создаётся **только при подтверждении email**. До этого пароль (argon2id) хранится в записи `pending_registrations`; ссылка из письма активирует её только вместе с паролем этой регистрации, поэтому чужая регистрация на твой email не даёт войти в аккаунт
- **Access token:** JWT (HS256, `typ: at+jwt`, `iss`, `aud`) на 15 минут, хранится только в памяти браузера
- **Refresh token:** непрозрачная случайная строка (32 байта, base64url), в БД — только HMAC-SHA256. Хранится в cookie `__Secure-refresh_token`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth`. Скользящий срок 14 дней, сессия — не дольше 30 дней с входа, до 5 сессий на учителя
- **Ротация семьями:** каждый refresh выдаёт новый токен в той же семье (семья = один вход). Повторное предъявление уже ротированного токена считается кражей: удаляется вся семья, другие устройства учителя не затрагиваются. «Выйти везде» удаляет все семьи
- **Выдача, ротация и отзыв сессий — по очереди.** Новая семья, ротация, «выйти везде», сброс и смена пароля берут одну advisory-блокировку учителя первой командой транзакции (`teacherSessionLock.ts`): иначе токен, выданный параллельно с отзывом, его переживал бы. Вход и привязка Google под блокировкой сверяют хэш пароля, с которым проверяли пароль: если его успели сменить — 401, сессии нет. Вход через Google и подтверждение email хэш не сверяют
- **Google OAuth:** для быстрой регистрации учителя

### Оценивание

- Оценка зависит от процента выполненного задания, включая частичный зачёт там, где он предусмотрен. `summarizeQuiz` сравнивает со шкалой точный процент и показывает его целую часть. Скорость прохождения не добавляет баллов.
- Учитель выбирает, **ставить ли оценку**, для типов с оцениванием. «Открой пары» (`flippairs`) и «Пазлы» (`puzzle`) не используют шкалы оценок.
- **«Расставь по порядку» (`rankorder`, [ADR-0025](adr/0025-rankorder-grading.md))** считается по позициям: карточка на своём месте — 60 баллов, иначе — 0 (вес равен числу карточек N, от 3 до 10). Шкалу и показ ответов в БД разрешает миграция `20261222180000_rankorder_grading`: без неё прежнее CHECK-ограничение отклоняет сохранение.
- **Шкала** — упорядоченный список порогов «минимальный процент → оценка» (`[{ minPercent: 95, label: "10" }, …]`)
- **Шесть встроенных шкал:** 10-балльная (`ten`), 5-балльная (`five`), буквенная A–F (`letter`), 12-балльная (`twelve`), немецкая от 1 до 6, где 1 — высшая (`german`), и «зачёт/незачёт» (`passfail`). Их пороги заданы в `packages/shared/grading/scales.ts`.
- **Своя шкала** (`custom`): учитель задаёт от 2 до 12 порогов и меток для задания. Пороги хранятся в `quizzes.custom_grading_scale`; произвольные метки отображаются дословно.
- При добавлении встроенной шкалы обновить общий перечень, локализованные названия и ограничение `grading_scale` в БД.
- **Сопоставление** считается так же: процент верных пар через `summarizeQuiz` (верная пара — 60 баллов, неверная или пустая — 0, частично верных нет). **«Да/нет»** — так же: верный ответ — 60 баллов, неверный или `null` — 0

### Результаты учащихся

- Сервер проверяет ответы и возвращает учащемуся индивидуальный итог; оценки нет, если учитель её не включил. Отдельные попытки, ответы, имена учащихся и время прохождения в таблицах статистики не хранятся. Журнала оценок по учащимся нет.
- Учитель видит статистику своего задания: число завершений, средний процент и счётчики по вопросам. Поддерживаются 11 типов, кроме `flippairs`, `rankorder` и `puzzle` ([ADR-0022](adr/0022-anonymous-activity-stats.md)). API отчёта и сброса: `GET` и `DELETE /api/quizzes/:id/stats`.
- Учитываются завершения по ссылке или коду учителя, не прохождения из публичной библиотеки и не предпросмотр с другим шаблоном. Счётчик завершений не равен числу разных учащихся: повторные прохождения учитываются. Изменение вопросов сбрасывает предыдущую статистику; перенос в папку и переименование сохраняют её.
- Повторно пройти задание можно сколько угодно, ограничений нет
- **Принятый риск (решение пользователя, 2026-11-13).** В режиме «скрывать ответы» правильные ответы можно подобрать многократными прохождениями, сравнивая процент: сервер без состояния, перепрохождения не ограничены. Режим защищает от подсматривания, не от целенаправленного подбора. В режиме «показывать» `check` можно вызвать до ответа — это допустимо, ответы и так показываются
- **Расширение принятого риска для сопоставления (ADR 0013).** При `showAnswers: false` можно отправлять частичные ответы (`null` у остальных пар) и по проценту проверять одну пару за запрос: до ~n² запросов `finish`, то есть до 100 при 10 парах — укладывается в лимит `finish` 120/мин с одного IP. Защиту не добавляем
- **Расширение принятого риска для «да/нет» (ADR 0016).** Ответа всего два, поэтому при `showAnswers: false` частичными ответами (`null` у остальных утверждений) каждое утверждение выясняется за один запрос `finish`: N+1 ≤ 31 вызов при 30 утверждениях, меньше лимита `finish` 120/мин с одного IP. Защиту не добавляем (решение пользователя). `check` у «да/нет» доступен только при `showAnswers: true`, когда ответы и так показываются
- **Расширение принятого риска для «Расставь по порядку» ([ADR-0025](adr/0025-rankorder-grading.md)).** При `showAnswers: false` порядок можно подобрать повторными запросами `POST /rank-order/finish` (~N² запросов при N ≤ 10, в пределах лимита `finish` 120/мин с одного IP). Защиту не добавляем. `POST /rank-order/check` доступен только в режиме практики (`gradingScale === null` и `showAnswers === true`), иначе возвращает 404
- Имя ученика не спрашивается

### Викторины и игра

- **Модель `quizzes`:** одна таблица для всех типов из `ACTIVITY_KINDS`. Колонка `type` определяет схему `questions` (JSONB; историческое имя сохранилось для всех форматов). В строке также хранятся уникальные `shareToken` и `joinCode`, настройки ответов и оценивания, папка, тема, таймер и `deletedAt`.
- Форму содержимого проверяют схемы по типам в `packages/shared/schemas`, ограничения БД заданы миграциями Prisma. `timerMode` и `timeLimitSeconds` преобразуются через `timerFromColumns` и `timerToColumns` (ADR 0012). Запросы для одного типа фильтруют по `type`; списки, лимит и корзина работают со всеми типами.
- **Лимит:** не больше `MAX_ACTIVITIES_PER_TEACHER = 100` неудалённых заданий **всех типов** на учителя (`packages/shared/schemas/quiz.ts`; `MAX_QUIZZES_PER_TEACHER` — псевдоним). Сверх лимита `POST /api/quizzes`, `POST /api/matchings`, `POST /api/true-false` и «Взять себе» отвечают 409. Проверка не атомарна: две параллельные попытки на последней викторине могут обе пройти
- **`/api/quizzes`** (кабинет, Bearer на всех маршрутах): `GET /` список, `POST /` создать, `GET|PATCH|DELETE /:id`. Владелец проверяется в каждом запросе; чужая, удалённая и несуществующая викторина (в том числе невалидный `:id`) дают одинаковый 404, не 403. Список `GET /` общий для всех типов: у элемента есть `type`, у сопоставления `questionCount` — число пар, у «да/нет» — число утверждений
- **Редакторы отдельных типов** используют свои маршруты, например `/api/matchings` и `/api/true-false`. Проверяются владелец, активность и тип записи. Для `PATCH /:id` нужен точный `If-Match` из `ETag` ответа чтения, создания или сохранения. Отсутствующая ревизия или `*` дают 428, некорректный формат — 400, устаревшая ревизия — 412. Создание, перенос в папку, корзина, восстановление и игра не требуют этой ревизии.
- **Публикация в библиотеку** включена по умолчанию. Все учителя могут скрыть отдельное задание при создании или редактировании (`hiddenFromLibrary`, [ADR-0024](adr/0024-library-visibility.md)). Ссылка и код остаются рабочими. Копии из библиотеки и при смене шаблона создаются скрытыми.
- **`/api/play/:shareToken`** (публично, лимит по IP):
  - `GET /` — задание любого типа, ответ — union по `type`. Викторина (`type: 'quiz'`) — без правильных ответов: тексты вариантов, `selectCount`, `version`, `timer` (режим и лимит публичны, не секретны). Сопоставление (`type: 'matching'`) — `definitions` в порядке учителя и `terms`, которые сервер перемешивает заново при каждом запросе (Fisher–Yates на CSPRNG, `secureShuffle`), без пар и без id: связи слова с определением в ответе нет
  - `POST /check` — правильные индексы вопроса; при `showAnswers: false` отвечает 404, как будто маршрута нет
  - `POST /finish` отвечает `{ result }` с процентом, оценкой при выбранной шкале и количеством полностью и частично верных ответов. Пустой ответ даёт 0 баллов за вопрос. Индивидуальная попытка не записывается; агрегаты описаны выше.
  - 409 — `version` не совпала с текущей (учитель изменил вопросы, ответы или настройки проверки); 400 — индексы выбранных вариантов вне диапазона или неверное число отмеченных у непустого ответа (`check` пустой выбор тоже отклоняет)
  - `version` ([ADR-0040](adr/0040-play-version-by-content.md)) — отпечаток того, от чего зависит начатая игра: тип, содержимое и порядок вопросов, показ ответов, случайный порядок, шкала, таймер и `id` задания. Название, раздел, тема, видимость и сохранение без правок её не меняют, и начатые игры продолжаются. Это HMAC-SHA256 с `HMAC_SECRET` и префиксом `play-version:v1:`, а не простой хэш: версию видит гость, по хэшу он мог бы проверять догадки о скрытых ответах. Смена `HMAC_SECRET` один раз сбрасывает начатые игры. Код — `quizVersion.ts`; проверка ревизии в редакторе (`If-Match`, 412) по-прежнему использует `updatedAt`
  - Случайный порядок после смены шаблона зависит только от `id` задания (`templateSeedKey`), поэтому получение игры, проверка и сохранённая копия совпадают и после безвредной правки. Кэш смены шаблона хранится по `id` и `updatedAt` (`switchCacheKey`): в нём есть название и тема
  - `POST /matching/finish` — только для сопоставления, под тем же лимитером `finish`. Тело `{ version, answers: (string | null)[] }`: `answers[i]` — текст слова для определения `i`, `null` — «не отвечено» (0 за пару). Длина строго равна числу пар; слово не из задания (сравнение по точному тексту) и повтор слова — 400; устаревшая `version` — 409. Ответ — `{ result }` и `review` (`{ correct, term }[]`) только при `showAnswers`, иначе поля нет. `/check` у сопоставления нет. Токен задания другого типа на чужом маршруте — 404
  - «Да/нет» (`type: 'truefalse'`, ADR 0016): `GET /` — `statements` в порядке учителя, `showAnswers`, `timer`, `version`, правильных ответов нет нигде
  - `POST /true-false/check` — тело `{ version, index, answer }`, ответ `{ correct }`; только при `showAnswers`, иначе 404; индекс вне диапазона — 400; лимитер `check`
  - `POST /true-false/finish` — тело `{ version, answers: (boolean | null)[] }`, `null` — «не отвечено» (0 баллов); длина строго равна числу утверждений, устаревшая `version` — 409; лимитер `finish`. Ответ — `{ result }` и `review` (`{ correct, answer }[]`) только при `showAnswers`, иначе поля нет
  - «Расставь по порядку» (`type: 'rankorder'`, [ADR-0025](adr/0025-rankorder-grading.md)): `GET /` отдаёт перемешанные карточки, `showAnswers` и `isGraded` (без шкалы и правильного порядка). `POST /rank-order/check` — только при `gradingScale === null && showAnswers === true`, иначе 404. `POST /rank-order/finish` — тело `{ version, order: string[] }`, лимитер `finish`, проверка совпадения множества карточек (400) и `version` (409); ответ `{ result }` и `review` (`{ correctPositions, correctOrder }`) только при `showAnswers: true`
- **Библиотека:** список содержит `type`, фильтр `?type=` принимает значения из `ACTIVITY_KINDS`. Страница `/library/quiz/<номер>-<slug>` открывает игру; «Взять себе» (`POST /api/library/:number/take`) создаёт непубличную копию и возвращает `{ quizId, type }`.
- **`/api/library/play/:number`** (публично, лимит по IP; ADR 0019): использует общие сценарии игры для поддерживаемых типов, но без записи статистики учителя. Публичный номер разрешается только для опубликованного, не удалённого и не скрытого модерацией задания. `shareToken` не попадает в ответ. При `showAnswers = false` гость не получает шаблоны, которые показывают ответы; вошедшему учителю доступны все ([ADR-0027](adr/0027-library-guest-templates.md), [ADR-0028](adr/0028-library-guest-anagram.md), [ADR-0032](adr/0032-library-guest-crossword.md)).

### Пазлы

Редактор `/teacher/puzzle/new` использует `/api/puzzles` и общую загрузку картинок с квадратным кадрированием. В `questions` хранится объект `{ imageId, size }`. Учитель выбирает сетку 2×2, 3×3, 4×4 или 5×5. В списках `questionCount` равен числу деталей. «Взять себе» создаёт отдельную копию файла.

Страница задания получает адрес картинки и размер поля. Контуры в редакторе и игре строит общий `puzzlePiecePath`. Перетаскивание и два нажатия фиксируют верные детали локально. Оценки, отправки результатов, преобразования в другие шаблоны и генерации по тексту нет.

### Сценарий игры

Учитель создаёт задание и делится ссылкой или коротким кодом. Учащийся проходит задание в своём темпе и видит итог. Таймер (без таймера / секундомер / лимит на всё задание) отсчитывается на клиенте; по истечении лимита оцениваемое задание завершается с учётом уже данных ответов (ADR 0012).

Одна страница `/play/<shareToken>` открывает все 14 форматов из каталога, включая викторину, сопоставление, «Да/нет» и пазлы. По ссылке учителя начальный язык выбирается по браузеру. Публичная библиотека использует ту же `PlayPage` по адресу `/library/quiz/<номер>-<slug>` и сохраняет язык текущей страницы.

### Интро на слабых устройствах

Общий код лежит в `entities/intro-theme/stage`, сцены используют его вместо своих проверок.

- **Видеокарты нет.** Если WebGL 2 рисует процессор (SwiftShader, llvmpipe), сборка тяжёлых шейдеров остановила бы страницу на 15–20 секунд. «Бабочка», «Кристаллизация» и темы на `useIntroStage` спрашивают `hasGraphics()` до загрузки сцены и не скачивают её. Большинство остальных проверяют `isSoftware()` уже в рендерере; у «Теории вероятностей» такой проверки нет.
- **Слабая видеокарта.** `isWeakGraphics()` узнаёт по названию недорогие и старые Adreno, Mali и PowerVR. Такие телефоны начинают сразу с лёгкого вида, а не после первых рывков: 30 кадров в секунду вместо 60, меньше точек и проще шейдер. Что именно упрощается, решает сама тема. Safari модель не называет, Firefox называет её приблизительно («or similar»), поэтому там работает только следующая проверка.
- **Кадров не хватает во время показа.** `stage/conductor.ts` и такие же проверки в темах со своим показом считают середину ряда кадров, чтобы одна заминка ничего не решала. Два медленных отрезка подряд (меньше 27 кадров в секунду) снижают чёткость до 0,75, затем до 0,5. Если и в самом лёгком виде меньше 8 кадров (у «Кристаллизации» — 12), сцена останавливается и начинается задание.
- **Мало памяти.** `isLightDevice()` (до 4 ядер, до 4 ГБ или узкий экран) выбирает картинки меньшего размера.
- **Размер холста меняется вместе со следующим кадром:** смена размера стирает холст, и без нового кадра экран мигнул бы.

Новую модель добавлять в `WEAK_RENDERER` после замера на настоящем телефоне: сервер и эмулятор скорость видеокарты не показывают.

### База данных

- **Soft delete:** `deletedAt` поле вместо физического DELETE — для отдельных сущностей вроде заданий. Задания, удалённые больше 30 дней назад (`DELETED_QUIZ_RETENTION_MS`), раз в сутки удаляются физически (`purgeDeletedQuizzes`)
- **Списки заданий** (кабинет и библиотека) не загружают `questions`: число вопросов считает база (`jsonb_array_length`)
- **Учитель удалён, а access-токен ещё жив** (до 15 минут): создание задания, загрузка картинки и «Взять себе» отвечают 401, а не 500
- **Удаление аккаунта учителя:** запись учителя и связанные данные, включая задания в корзине, удаляются из БД физически. Удаление строк картинок ставит их UUID в очередь `pending_image_deletions` в той же транзакции. Файлы по возможности удаляются сразу после коммита; очередь повторяет удаление после сбоя или перезапуска, даже если аккаунтов и картинок в БД больше нет.
- **Подтверждение удаления аккаунта.** Учитель с паролем подтверждает удаление паролем (`POST /api/auth/delete-account`), после этого страница открывает `/auth/account-deleted?status=deleted`. Учитель, у которого вход только через Google, — повторным входом в тот же Google-аккаунт:
  - `POST /api/auth/google/reauth/start` под Bearer создаёт одноразовую запись `pending_google_reauths` (HMAC от state, 5 минут) и cookie `oauth` с `purpose: reauth`; ответ — адрес Google, переход делает страница.
  - `/api/auth/google/callback` проверяет state, PKCE и nonce и совпадение `sub` с привязанным `googleId`. Затем в одной транзакции снимает запись, проверяет, что у учителя по-прежнему нет пароля, и удаляет его. Сброс и смена пароля гасят незавершённые подтверждения учителя: аккаунт с паролем удаляется только по паролю. Итог — на `/auth/account-deleted` (`?status=deleted` или `?error=<код>`), после удаления уходит письмо «Аккаунт удалён».
  - **Принятый риск (решение пользователя, 2026-11-12).** Google не подтверждает, что вход был повторным: при `max_age=0` `auth_time` в id_token не приходит, пароль Google не запрашивает (проверено на живом Google). Поэтому сервер проверяет, что в браузере вошли именно в Google-аккаунт учителя, но не то, что вход был только что. Человек за незаблокированным компьютером учителя, где открыты и кабинет, и Google, может удалить аккаунт без пароля. Смягчение: явное «Вы уверены?» до перехода в Google, письмо об удалении на адрес аккаунта. Чужой человек на своём устройстве аккаунт не удалит: ему нужен вход в Google-аккаунт учителя
- **Откат кода после появления строк `matching` (ADR 0013).** Старый код разбирает любую строку схемой викторины и отвечает 500 в кабинете, библиотеке и игре. Перед откатом кода: сохранить id строк (`SELECT "id" FROM "quizzes" WHERE "type" = 'matching' AND "deleted_at" IS NULL`), затем `UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'matching' AND "deleted_at" IS NULL`. После повторного выката строки из списка можно вернуть (`deleted_at = NULL`) в течение 30 дней, до purge. Порядок выката: миграция `add_quiz_type`, затем API и web вместе. Ручной откат миграции — в её заголовке
- **Откат кода после появления строк `truefalse` (ADR 0016).** Старый код разбирает любую строку схемой викторины и падает на строках `truefalse` так же, как на `matching`. Перед откатом кода: сохранить id строк (`SELECT "id" FROM "quizzes" WHERE "type" = 'truefalse' AND "deleted_at" IS NULL`), затем `UPDATE "quizzes" SET "deleted_at" = now(), "is_public" = false WHERE "type" = 'truefalse' AND "deleted_at" IS NULL`. После повторного выката строки из списка можно вернуть (`deleted_at = NULL`) в течение 30 дней, до purge. Порядок выката: миграция `add_truefalse_type`, затем API и web вместе. Ручной откат миграции — в её заголовке
- **Явные @@index** на всех FK полях для производительности
- Сводная статистика хранится в `quiz_stats` и `quiz_item_stats`, без записей отдельных учащихся или попыток.

### Изображения (Яндекс Object Storage)

- **Таблица `quiz_images`:** `id` (UUID задаёт сервер), `teacherId`, `quizId` (null — картинка ещё не сохранена в викторине или отвязана), `createdAt`. Файл — `quiz-images/<id>.webp` в бакете; URL в БД не хранится, его строит `publicUrl`. FK на учителя и задание — `ON DELETE CASCADE`. При переносе задания в корзину строки и файлы картинок сохраняются. Индексы `teacher_id`, `quiz_id`, `(quiz_id, created_at)`
- **Привязка:** в вопросах и вариантах викторины — `imageId`. Сохранение викторины в одной транзакции привязывает картинки (только свои и существующие, одна картинка — в одном месте) и отвязывает убранные; файлы отвязанных удаляются после коммита
- **`POST /api/quiz-images`** (Bearer): multipart, ровно один файл в поле `file`, до 15 МБ (`MAX_IMAGE_UPLOAD_BYTES`). Формат — по сигнатуре и `sharp`, не по имени и Content-Type: только JPEG, PNG, WebP. Результат всегда перекодируется в WebP (до 1200 px по большей стороне, без EXIF/GPS). Ответ 201 `{ image: { id, url } }`; 400 — нет файла, слишком большой, не картинка; 408 — тело не пришло за 120 с (`UPLOAD_BODY_READ_TIMEOUT_MS`, слот освобождается); 503 — хранилище недоступно или не настроено, а также все слоты обработки заняты (`Retry-After`)
- **Лимиты загрузки** (`features/quiz-images/limits.ts`): в час — 120 на учителя, 300 на IP; одновременно — 4 всего, 2 на учителя и 2 на IP (слот занимается до чтения тела); `sharp` обрабатывает одну картинку за раз, очередь — до 8
- **Порт `ImageStorage`** (`shared/infrastructure/imageStorage.ts`): `put`, `remove`, `listObjects`, `publicUrl`. Реализации: S3 Яндекса (`@aws-sdk/client-s3`, регион `ru-central1`, path-style, таймауты и 3 попытки), в памяти — в тестах (`tests/fakes/memoryImageStorage.ts`). Вне production без переменных хранилища `createImageStorage` возвращает `null` — загрузка отвечает 503, викторины с картинками не сохраняются. Ключ проверяется шаблоном перед каждой операцией; сбой S3 — `ExternalServiceError` только с HTTP-статусом, без ключей и адресов
- **Отдача:** браузер читает файлы напрямую по `IMAGES_PUBLIC_BASE_URL/<key>`. Новые файлы и копии записываются с `Cache-Control: private, max-age=3600`: браузер хранит картинку час и не загружает её заново при каждом прохождении. Поэтому удалённая картинка может ещё до часа открываться у того, кто её уже видел. Файлы, загруженные раньше, сохраняют прежний заголовок `private, no-store`.
- **Загрузка и копирование.** До записи в S3 API резервирует UUID в `pending_image_deletions`. Поле `created_at` для резерва задаёт момент, с которого разрешена очистка, через сутки. Создание строки `quiz_images` и снятие действующего резерва выполняются одной транзакцией. Сбой до фиксации оставляет ключ для очистки. При неопределённом исходе создания задания немедленно удаляются только файлы, для которых БД подтвердила удаление отвязанных строк.
- **Очистка при старте и затем раз в сутки** (`makeCleanupImages`, расписание в `src/index.ts`):
  1. Очистка пропускает занятые и ещё действующие резервы, сверяет ключи с БД и обходит очередь по UUID. При частичном отказе S3 успешные ключи снимаются с очереди, остальные повторяются в следующий запуск. Ошибка одной партии не задерживает последующие. Отвязанные строки старше суток тоже очищаются. Сверка всего бакета для этого не нужна.
  2. `IMAGE_STORAGE_RECONCILE=false` (значение по умолчанию в production Compose) отключает только сверку бакета. Очередь и очистка отвязанных строк продолжают работать.
  3. `IMAGE_STORAGE_RECONCILE=preview` запускает только сверку: задача очистки не меняет БД и ничего не удаляет из бакета. В журнал идут количества, не ключи. Режим не делает весь API доступным только для чтения и не останавливает другие задачи.
  4. `IMAGE_STORAGE_RECONCILE=true` дополнительно удаляет файлы старше суток без строки в `quiz_images`. Это допустимо только для бакета, выделенного этой БД. Неполный обход, пустая таблица или более 100 кандидатов блокируют удаление; файлы без даты и ключи другого формата пропускаются. Эти предохранители не доказывают, что непустой снимок БД и бакет согласованы.
- **Dev-бакет:** отдельный бакет (не прод), публичное чтение объектов, список объектов закрыт; сервисный аккаунт с правами только на этот бакет. Версионирование и логирование бакета **выключены**: в логах доступа были бы IP учеников, в старых версиях — удалённые файлы (GDPR)
- **Переменные окружения** (`shared/config/env.ts`) задаются **все вместе** или ни одной; в production обязательны, адреса — только `https://`:
  - `YANDEX_S3_ENDPOINT` — origin без пути (`https://storage.yandexcloud.net`)
  - `YANDEX_S3_BUCKET` — имя бакета
  - `YANDEX_S3_ACCESS_KEY`, `YANDEX_S3_SECRET_KEY` — ключ сервисного аккаунта
  - `IMAGES_PUBLIC_BASE_URL` — публичный адрес бакета без `/` в конце, query и логина (`https://storage.yandexcloud.net/nataskium-dev`)
  - `IMAGE_STORAGE_RECONCILE` — режим очистки изображений: `false`, `preview` или `true`. Production Compose передаёт `false` по умолчанию. При запуске production API вне Compose укажи значение явно.

### Резервное копирование и восстановление БД и изображений

1. БД и изображения восстанавливаются как одна пара. У согласованной пары должны быть общая точка отсечения записей, сохранённый список или версии объектов и зафиксированная версия приложения и миграций. Если нет штатного способа получить согласованную пару, на время снятия снимков останови запись в БД и бакет, включая фоновые задачи. Храни резервные копии отдельно, с ограниченным доступом и утверждённым сроком хранения.
2. Сначала восстановить пару в отдельные БД и бакет с отдельными учётными данными. Не запускать рабочий API или фоновые задачи на восстанавливаемой паре и не допускать публичный трафик. Для предварительного запуска API использовать только расходную копию этой пары, режим `preview` и учётные данные без права менять бакет: независимо от режима сверки API запускает и другие задачи БД. Значение `false` **не** останавливает удаление по очереди.
3. До включения обслуживания проверить на стенде совместимость схемы с выбранной версией приложения и доступность файлов у активных заданий и заданий в корзине. Сопоставить найденные расхождения и ожидающие удаления с манифестом снимков. На отдельной тестовой паре пройти путь «восстановить задание из корзины → открыть его с изображениями». Не удалять файлы из перечня расхождений и не перезаписывать рабочую БД или бакет по одному.
4. Если проверка не сошлась, оставить пару вне эксплуатации и уточнить снимки. Перед переключением сохранить рабочую пару для отката и удалить из восстановленной БД входы и одноразовые ссылки: иначе снова заработают сессии, отозванные после снимка. Выполнять до запуска API: `TRUNCATE refresh_tokens, pending_registrations, password_resets, pending_google_links, pending_google_reauths;`. К состоянию снимка вернутся и способы входа: старые пароли и привязки Google, снятые сбросом пароля после снимка. Учителей, которые меняли пароль после даты снимка, нужно попросить сбросить его ещё раз. Включать `true` отдельным решением, после подтверждения согласованности, назначения ответственного и проверки возможности отката.

**Регулярная копия.** `node scripts/backup.mjs --dir <папка вне проекта> --env-file <файл окружения>` запускается на сервере из корня проекта. Нужны только Node и работающий Compose. Скрипт снимает `pg_dump`, проверяет, что файл читается целиком, извлекает список картинок из самого дампа через `pg_restore` и докачивает их и удаляет копии старше 14 дней (`--retention-days`) вместе с картинками, которых нет ни в одной оставшейся копии. Код выхода: 0 — успех, 1 — копия не создана (прежние не тронуты), 2 — копия есть, но часть картинок не скачалась, 3 — копия есть, но старые копии удалить не удалось. Картинки докачиваются сразу после снимка БД, запись при этом не останавливается: картинка, удалённая в эти минуты, попадёт в число недостающих. Пример для cron: `15 3 * * * cd /srv/nataskium && node scripts/backup.mjs --dir /var/backups/nataskium --env-file .env.production`.

Папка на том же сервере не спасает от потери сервера: её нужно копировать в отдельное хранилище. Место, срок хранения и получателя сообщений о сбое выбирает владелец.

Для локальной репетиции из корня проекта: `node --import tsx scripts/restore-drill.mts --synthetic`. Нужны установленные зависимости и локальный Docker с образом из `docker-compose.test.yml` (`docker compose -f docker-compose.test.yml pull`). Образы закреплены по digest и сами не обновляются: при обновлении зависимостей проверять и их. Скрипт создаёт две одноразовые БД без сети и опубликованных портов, выполняет `pg_dump` и `pg_restore`, копирует файлы двух снимков и проверяет, что предпросмотр не удаляет объекты, даже если нашёл расхождение. Затем он восстанавливает задание из корзины через API и сверяет SHA-256 изображений по адресам из ответа. Реальные БД и бакеты не используются; права доступа, версии объектов и восстановление в Яндекс Object Storage нужно проверять отдельно.

### Мониторинг

Снаружи проверять `https://<домен>/api/library/groups`: ответ 200 подтверждает работу Caddy, API и БД, а `https://<домен>/` — фронтенда. `/ready` наружу не открыт, его использует только Compose. Сервис проверки и получателя оповещений выбирает владелец. В журналах API искать `Email budget exhausted`: общий бюджет писем исчерпан, новые регистрации не получают письмо.

### Модерация библиотеки

Номер задания — в адресе `/library/<номер>-…`. Из корня проекта на сервере:

`docker compose --env-file .env.production -f docker-compose.production.yml run --rm --no-deps migrate node scripts/library-moderation.mjs hide <номер>`

`show` показывает состояние, `restore` возвращает задание. Скрытое задание пропадает из библиотеки, но открывается по личной ссылке учителя; учитель сам вернуть его в библиотеку не может. Адрес для жалоб выбирает владелец.

### Лимиты тела запроса

Ставятся глобально в `app.ts` по пути (`bodyLimitFor`), сверх лимита — 413:

- `/api/quizzes` и `/api/quizzes/*` — 160 КБ (50 вопросов с картинками)
- `POST /api/quiz-images` — 16 МБ, но в своём роутере: после проверки токена, лимитов и слота загрузки, иначе тело читалось бы до них
- всё остальное, включая неизвестные адреса, — 100 КБ

### Платежи

- Учитель платит за подписку через PayPal, в том числе картой без аккаунта PayPal. Детали тарифов — не решены

### CORS

Настраивается **первым middleware** в `app.ts`, до любых маршрутов. Разрешён только origin фронтенда из `WEB_ORIGIN`, с `credentials`; `*` не используется. `refresh` и `logout` по cookie дополнительно проверяют заголовок `Origin`.

### Rate limiting

Лимиты хранятся в памяти и требуют **одной реплики** `api`. Production API и локальный Docker запуск через `tsx watch` захватывают сессионную блокировку PostgreSQL на отдельном соединении до приёма запросов. Второй процесс с той же БД не запустится. Потеря соединения блокировки завершает процесс. При штатном завершении дочерний API освобождает блокировку до выхода. Нужен прямой доступ к PostgreSQL или пул с закреплением сессии.

- Ключ по IP — адрес сокета; для IPv6 — его сеть /64. `X-Real-IP` принимается только от адресов из `TRUSTED_PROXY_IPS` (Caddy), `X-Forwarded-For` не используется
- Лимиты по email считаются по нормализованному адресу: неудачные входы, письма регистрации
- **Общий потолок писем** поверх лимитов на адрес (`features/auth/limits.ts`): письма регистрации — 20 в час и 60 в сутки на весь сервер, письма сброса — отдельно, 10 в час и 30 в сутки. Без него скрипт со случайными адресами выбрал бы квоту Resend (бесплатный тариф — 100 писем в сутки), и учителя остались бы без писем сброса. Сверх потолка письмо не уходит, ответ прежний (202), в лог — `Email budget exhausted` не чаще раза в час. Чтобы один адрес не выбрал весь бюджет сброса, `POST /forgot-password` ограничен на IP: 3 в час и 6 в сутки, дальше 429
- **Время запроса к БД:** `statement_timeout` 5 с для всех соединений приложения (`shared/infrastructure/prisma.ts`): медленный запрос не держит общий пул
- **Лимит неудачных входов (ADR 0018).** Без «знакомого устройства» неудачи входа, подтверждения email и привязки Google считаются по email: 10 за 15 минут (`loginFailuresPerEmail`). После успешного входа по паролю браузер получает cookie `__Secure-device` (`httpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth/login`, 180 дней): `v1.<nonce>.<HMAC-SHA256(HMAC_SECRET, "device:v1:" + email + ":" + passwordHash + ":" + nonce)>`, без персональных данных. Вход с валидной для этого email cookie считает неудачи по nonce устройства (`loginFailuresPerDevice`, 10 за 15 минут), а счётчик email не трогает: чужие неверные пароли такому учителю вход не блокируют. Невалидная, чужая или отозванная cookie — как её отсутствие; смена или сброс пароля отзывают все cookie (в подписи текущий `passwordHash`), поэтому `login` читает учителя до резерва. Cookie переживает выход. Выход cookie не стирает; удаление аккаунта (паролем и через Google) — стирает. Смена пароля и удаление аккаунта вошедшим учителем считают неудачи по его id (`accountFailuresPerTeacher`, 10 за 15 минут). Ограничение: с нового устройства во время атаки на email вход закрыт, остаются сброс пароля и вход через Google
- Числа — в `features/auth/limits.ts` (`PRODUCTION_LIMITS`); `src/index.ts` передаёт их всегда, независимо от `NODE_ENV`
- Маршруты ученика — `features/play/limits.ts` (`PLAY_LIMITS`), на IP, в минуту: `GET` — 120, `check` — 600, `finish` — 120; не больше 100 000 отслеживаемых ключей. Лимиты мягкие: за школьным NAT играет целый класс. `/api/library/play/*` использует **те же экземпляры** (`playLimiters` в `app.ts`): бюджет на IP общий с `/api/play`
- Загрузка картинок — `features/quiz-images/limits.ts` (`IMAGE_UPLOAD_LIMITS`), см. «Изображения»
- Кабинет учителя `/api/quizzes` — `features/quizzes/limits.ts` (`QUIZ_LIMITS`), на учителя (ключ — `teacherId` из токена): чтение — 120 в минуту, запись (`POST`, `PATCH`, `DELETE`) — 60 в минуту, создание — ещё и не больше 200 в сутки. `/api/matchings` и `/api/true-false` используют **те же экземпляры** лимитеров (`teacherActivityLimiters` в `app.ts`): квота учителя общая на все типы заданий
- `GET /api/auth/me` — `mePerIp`, 300 за 15 минут на IP

### Деплой: Caddy, заголовки и CSP

**Перед публичным запуском** нужно проверить production Compose и пройти репетицию восстановления на изолированном стенде. Caddy стоит спереди, Hono и Nuxt за ним; страницы отдаёт только Nuxt.

```
браузер → Caddy ─┬─ /api/*     → Hono (api:3001)
                 └─ остальное  → Nuxt (web:3000)
```

- Заголовки страниц и CSP заданы в `deploy/Caddyfile`, а не в коде приложения. Их работу проверяет сценарий production smoke; наличие конфигурации не подтверждает, что рабочее окружение уже проверено.
- Нужны: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`; убрать `X-Powered-By`
- `Cross-Origin-Opener-Policy`: `same-origin-allow-popups`, иначе вход через Google во всплывающем окне может не работать
- Caddy перезаписывает `X-Real-IP` адресом TCP-пира, иначе клиент подделает заголовок и обойдёт rate limiting. У Caddy в compose — статический IP, он же в `TRUSTED_PROXY_IPS` (в production переменная обязательна)
- Caddy не срезает префикс `/api`: маршруты API и `Path` refresh-cookie рассчитаны на `/api/*`
- `Referrer-Policy: no-referrer` на страницах `/auth/**`: токены из писем приходят во фрагменте `#token=`, но и сам адрес страницы не должен уходить на сторонние ресурсы
- То же `Referrer-Policy: no-referrer` на `/play/**`: `shareToken` лежит в самом адресе страницы
- Hono ставит `secureHeaders` только на ответы API

**CSP через hash, не nonce:** nonce несовместим с кешем HTML (`swr`). В `script-src` нет `'unsafe-inline'`; в `style-src` он нужен из-за атрибутов `style` и inline-тегов `<style>`. В `img-src` нужен `data:`, иначе пропадут CSS-маски в `WhyUs` и `HowToStart`. **К деплою:** в `img-src` добавить домен хранилища картинок (origin из `IMAGES_PUBLIC_BASE_URL`), иначе картинки викторин в редакторе и на странице задания не покажутся.

Hash не пишется вручную, в отличие от NatsDoll:

1. После сборки скрипт считает hash inline-скриптов Nuxt (`importmap`, `__NUXT__`) и передаёт в Caddy через переменную окружения: `script-src 'self' {$CSP_SCRIPT_HASHES}`
2. Playwright открывает за Caddy `/` и страницу с `ssr: false`; нарушения CSP останавливают деплой. Устаревший hash не ломает сборку, но блокирует скрипты, и сайт перестаёт быть интерактивным

**Проверено на `/` и 404:** выполняются два одинаковых inline-скрипта, `importmap` и `__NUXT__`, стабильные между запросами. В `__NUXT__` есть `buildId`, поэтому hash меняется при каждой сборке.

Скрипт `scripts/nuxt-csp.mjs` собирает хеши в том числе для входа и кабинета. Перед выпуском проверить в собранном окружении, что обе страницы работают за Caddy без нарушений CSP.

Если `apps/api` окажется на другом домене, его нужно добавить в `connect-src`.

### Начальная миграция

2026-12-23, до появления рабочей БД, 44 миграции объединены в одну: `20261223120000_initial`. Старые файлы есть в истории git, их имена ещё встречаются в ADR.

- CHECK, частичные индексы, триггеры и разделы библиотеки дописаны в файле вручную: Prisma их не описывает. CHECK сверяет `apps/api/tests/migrations.test.ts`.
- Дальше только новые миграции. Объединять снова нельзя, как только появится рабочая БД.
- БД, где применены все 44 старые миграции, переводится так: сделать копию, выполнить `DELETE FROM _prisma_migrations`, затем в `apps/api` — `npx prisma migrate resolve --applied 20261223120000_initial --config prisma7.config.ts`. Пустую БД достаточно пересоздать.

### Ограничения контейнеров

В production Compose у контейнеров сняты лишние права (`cap_drop: ALL`, `no-new-privileges`), журналы ограничены 5 файлами по 10 МБ. Пределы памяти: `DB_MEMORY_LIMIT` и `API_MEMORY_LIMIT` — по 1 ГБ, `WEB_MEMORY_LIMIT` — 512 МБ, `PROXY_MEMORY_LIMIT` — 256 МБ. В сумме это до 2,75 ГБ: на меньшем сервере значения нужно уменьшить в файле окружения.

### Решения до публичного запуска

- **Публичные материалы (H10, [ADR-0024](adr/0024-library-visibility.md)).** Владелец согласует сведения о публикации заданий и изображений, условиях использования, обработке данных и канале связи. До запуска проверить, что согласованные страницы и контакты открываются на поддерживаемых языках.
  Подключение текстов выполняется через `APPROVED_LEGAL_DOCUMENTS` в `apps/web/src/shared/config/legalDocuments.ts`. Пока они не утверждены, `/privacy` и `/refund` показывают статус без текста документа и закрыты от индексации. Маршрут `/terms` до согласования возвращает 404 и отсутствует в меню. Адрес `hello@nataskium.com` из прежнего футера требует подтверждения владельцем.
- **База данных.** Заново просканировать образ `postgres` и закрепить его по digest. Пароли передавать через `secrets`, а не переменными окружения: иначе они видны в `docker inspect`.
- **Внешние резервные копии.** Отложены до появления реальных пользователей; настроить до запуска.
- **`hreflang`.** Отложен до запуска: нужен публичный адрес сайта в настройках i18n.
- **Пути с `//`.** Проверить, что Caddy отклоняет или нормализует адреса, начинающиеся с `//`: в Nuxt так обходили правило `ssr: false` для страниц входа (GHSA-r99w-jh2x-3mg9).
- **Гостевой ИИ (R02).** Сохранять `ASSISTANT_GUEST_AI_ENABLED=false` в production, пока владелец не решит, нужна ли гостевая отправка вопросов внешнему провайдеру. До включения определить состав отправляемых данных, настройки обработки и понятное предупреждение до отправки.
- **Малые группы (R03).** Отчёт публикуется целиком на 5, 10, 15 и далее завершениях, без промежуточного прогресса. После перехода со старого отчёта нужны пять новых завершений. Порог не означает пять разных учащихся и не гарантирует анонимность. См. [ADR-0022](adr/0022-anonymous-activity-stats.md).

---

## Позже (не в первой версии)

### Режимы игры (возможно, не будут никогда)

- **Живая игра в классе** — экран проектора + телефоны учеников, все отвечают одновременно. Потребует WebSocket (`@hono/node-ws`) на Hono-сервере; комнаты in-memory → одна реплика `api`. Ученик вводит имя или ник, оно живёт только в памяти комнаты
- **Домашнее задание** — срок сдачи, после которого ссылка закрывается

### Индивидуальные результаты (не реализовано)

Если появится журнал индивидуальных прохождений у учителя, отдельно нужно решить:

- Таблица результатов в кабинете учителя
- Какая попытка засчитывается: первая / лучшая / последняя — выбор учителя для каждого задания
- Оценка «замораживается» в момент завершения попытки — изменение шкалы не пересчитывает её
- «Тот же ученик» без аккаунта = то же имя в рамках задания (без учёта регистра и пробелов)
- Срок хранения и удаление данных учеников (GDPR, COPPA), «корзина» перед окончательным удалением

### Суперадмин и админка

Две роли: учитель и суперадмин. Суперадмин видит в админке всех учителей и их задания — для модерации контента, который видят дети, и для поддержки учителей. Делается отдельным шагом вместе с админкой; авторизация учителя строится так, чтобы роль добавлялась одной миграцией.

- Суперадмина нельзя создать через регистрацию или API — только командой на сервере
- Двухфакторный вход обязателен
- Журнал действий: кто, когда и что смотрел или менял
- Правило «учитель видит только своё» остаётся; доступ суперадмина — явное исключение, которое проверяется в каждом use-case

---

## Открытые вопросы

- Типы игр и шаблоны заданий для первой версии
- Языки интерфейса и мультиязычность (i18n)
- Тарифы и что входит в бесплатный план

---

## Правила разработки

### Что обязательно делать

- ✓ Экспортировать публичный API через `index.ts`
- ✓ Импортировать строго сверху вниз по слоям ФСД
- ✓ Писать unit-тесты рядом с компонентом
- ✓ Использовать composables для логики
- ✓ Использовать Zod-схемы из shared для валидации
- ✓ Инжектировать зависимости через параметры

### Что нельзя делать

- ✗ Deep imports (импортировать из подпапок минуя `index.ts`)
- ✗ Импортировать снизу вверх по слоям ФСД
- ✗ Писать логику в компонентах (переносить в composables)
- ✗ Использовать Prisma в presentation слое
- ✗ `rgba()` — использовать `rgb(r g b / alpha)`
- ✗ Менять готовые анимации Ната без запроса
- ✗ Коммитить без явного запроса пользователя
