# Plan: Nat Assistant (Виджет «Нат-помощник» v1)

## Goal
Реализовать mobile-first (375 px) виджет «Нат-помощник» с парящими облачками, анимациями плоского Ната, контекстными вопросами по маршруту и локальным поиском по базе знаний во всех четырёх локалях, работающий на страницах сайта (кроме страниц прохождения игры `/play/:token` и `/library/quiz/:slug`) без ИИ и без бэкенда.

## Architectural Decisions

1. **Точка монтирования:** `apps/web/app/app.vue` (рядом с `<NuxtLayout><NuxtPage /></NuxtLayout>`).
   - Покрывает лэйауты `default.vue`, `teacher.vue`, `auth.vue` (достаточно `app.vue`, без `error.vue`).
   - На страницах прохождения игры (`/play/:token` и `/library/quiz/:slug`) виджет **скрывается**, чтобы учащиеся не пытались спрашивать у Ната ответы и кнопка не перекрывала игровые элементы.
   - Компонент не пересоздаётся при клиентских переходах между страницами, а реагирует на `route.fullPath` через `watch`.
2. **Pinia `store.ts` не нужен:** состояние помощника локально для одного инстанса в `app.vue` и не требуется другим слайсам. Достаточно composable `useNatAssistant.ts`.
3. **Переиспользование Ната и анимации глаз (без нарушения FSD и без правок `src/shared/nat/`):**
   - `src/shared/nat/` **не трогаем** (правило проекта: готовые сцены Ната не менять без запроса).
   - Создаём `src/shared/lib/useNatEyes.ts` — переиспользуемая логика моргания (1800–5000 мс, 25% двойное моргание через 260 мс), периодической улыбки (6500–12000 мс на 1500 мс), принудительной улыбки `triggerHappy(durationMs)` (при открытии оверлея и при ответе Ната), паузы через `useOffscreenPause` и отключения при `prefers-reduced-motion: reduce`.
   - Создаём `src/shared/ui/NatBadgeIcon.vue` — плоский SVG Ната в геометрии и цветах фавиконки (`viewBox="460 180 284 328"`, антенна `#93B0F9`, силуэт и глаза `#FFFFFF`, без свечения), использует `useNatEyes`, пропсы `size` и `paused?: boolean`, `defineExpose({ triggerHappy })`.
   - `src/shared/ui/AppLogo.vue` в v1 **не меняем**, чтобы диф был хирургическим и не было риска регрессии логотипа (при желании `AppLogo.vue` можно позже перевести на `useNatEyes.ts` отдельным шагом).
4. **Без новых зависимостей:** все анимации (`clip-path`, CSS keyframes, `cubic-bezier`), поиск и a11y реализуются нативными средствами Vue 3 + SCSS.
5. **Безопасность и приватность:**
   - Никакого `v-html` — только текстовая интерполяция `{{ }}`.
   - Никаких HTTP-запросов и никакого сохранения данных учащихся — история диалога живёт только в памяти вкладки и очищается при сбросе/переходе.
6. **Z-index каскад (`apps/web/src/assets/styles/global.scss`):**
   - Добавить `--rgb-blue-light: 147 176 249;` (для прозрачных рамок `rgb(var(--rgb-blue-light) / 0.35)` по правилам CSS).
   - Каскад слоёв:
     ```scss
     --z-player-controls: calc(var(--z-player-rail) + 1);
     --z-nat-assistant-launcher: calc(var(--z-player-controls) + 1);
     --z-header: calc(var(--z-nat-assistant-launcher) + 1);
     --z-language-menu: calc(var(--z-header) + 1);
     --z-drag-chip: calc(var(--z-language-menu) + 1);
     --z-nat-assistant-overlay: calc(var(--z-drag-chip) + 1);
     ```
   - Почему так: свёрнутая кнопка «Спросить» выше контента страницы, футера и контролов проигрывателя, но **под** мобильной шторкой меню `AppHeader` (при открытии меню шапки не торчит поверх него). Открытый оверлей помощника — **над** шапкой и всем контентом, при этом нативные `<dialog>` (`AppDialog`, `AppConfirmDialog`) используют top-layer браузера и остаются выше оверлея.

## Files to Modify
- `apps/web/src/assets/styles/global.scss` — добавить `--rgb-blue-light`, `--z-nat-assistant-launcher` и `--z-nat-assistant-overlay` в каскад `--z-*` (сдвинув `--z-header` на `+1` от `--z-nat-assistant-launcher`).
- `apps/web/src/shared/lib/index.ts` — экспортировать `useNatEyes`.
- `apps/web/src/shared/ui/index.ts` — экспортировать `NatBadgeIcon`.
- `apps/web/app/app.vue` — импортировать `{ NatAssistant } from '@/widgets/nat-assistant'` и смонтировать `<NatAssistant />`.
- `apps/web/src/shared/i18n/locales/ru.ts` — добавить раздел `natAssistant` (источник типов `typeof ru`; терминология: «учащийся», «страница задания»).
- `apps/web/src/shared/i18n/locales/en.ts` — перевод раздела `natAssistant`.
- `apps/web/src/shared/i18n/locales/de.ts` — перевод раздела `natAssistant` (для учителя — «Sie», для учащегося на `/play` — «du» или нейтрально).
- `apps/web/src/shared/i18n/locales/fr.ts` — перевод раздела `natAssistant` (для учителя — «vous», неразрывный пробел `\u00a0` перед `: ? !`).

## Files to Create
- `apps/web/src/shared/lib/useNatEyes.ts` — composable анимации глаз Ната (моргание, двойное моргание, улыбка, `triggerHappy`, `useOffscreenPause`, `prefers-reduced-motion`).
- `apps/web/src/shared/ui/NatBadgeIcon.vue` — плоский SVG-портрет Ната в цветах фавиконки с живыми глазами.
- `apps/web/src/widgets/nat-assistant/index.ts` — публичный API слайса (`export { default as NatAssistant } from './NatAssistant.vue'`).
- `apps/web/src/widgets/nat-assistant/types.ts` — типы `AssistantContext`, `AssistantArticleId`, `AssistantArticleConfig`, `AssistantMessage`.
- `apps/web/src/widgets/nat-assistant/knowledgeBase.ts` — чистая логика:
  - `stripLocalePrefix(path: string): string` (на базе `SUPPORTED_LOCALES` и `DEFAULT_LOCALE` из `@nataskium/shared/locales`)
  - `resolveAssistantContext(path: string): AssistantContext`
  - `ASSISTANT_ARTICLES` (маппинг id статей → контексты `contexts: AssistantContext[]`)
  - `findAssistantAnswer(query: string, articles: ResolvedArticle[], context: AssistantContext): ResolvedArticle | null`
- `apps/web/src/widgets/nat-assistant/useNatAssistant.ts` — состояние (`isOpen`, `messages`, `isTyping`, `inputText`, `currentContext`), таймеры индикатора «3 точки» (с отменой при закрытии/сбросе/размонтировании и мгновенным ответом при `prefers-reduced-motion: reduce`), реакция на смену `route.fullPath`, блокировка скролла и обработка `Escape` / `Tab` focus-trap.
- `apps/web/src/widgets/nat-assistant/NatAssistant.vue` — главный компонент виджета (свёрнутая кнопка-выглядывание + оверлей с парящими облачками, BEM-стили строго mobile-first 375 px без `@include tablet` / `@include desktop`).
- `apps/web/src/widgets/nat-assistant/knowledgeBase.test.ts` — unit-тесты на `resolveAssistantContext` (все маршруты + локальные префиксы `/en`, `/de`, `/fr`) и `findAssistantAnswer` (точные, частичные, `ё`/`е`, приоритет текущего контекста, пустой ввод, фоллбэк).
- `apps/web/src/widgets/nat-assistant/NatAssistant.test.ts` — unit-тесты компонента (открытие/закрытие по кнопке, вуали и `Escape`, выбор чипса, отправка вопроса, фоллбэк, сброс `← Все вопросы`, отсутствие `v-html`).

## Route Contexts & Question Groups

Нормализация пути: сначала снимаем префикс локали (`/en`, `/de`, `/fr`), затем сопоставляем с реальными маршрутами `apps/web/app/pages/` и `packages/shared/routes/`:

| Контекст | Реальные маршруты | Контекстные чипсы (3 шт.) |
| --- | --- | --- |
| *(скрыт)* | `/play/:token`, `/library/quiz/:slug` | Виджет не отображается на страницах прохождения игры |
| `editor` | `/teacher/quiz/*`, `/teacher/matching/*`, `/teacher/true-false/*`, `/teacher/fill-blanks/*`, `/teacher/group-sort/*`, `/teacher/anagram/*`, `/teacher/flip-pairs/*`, `/teacher/crossword/*`, `/teacher/word-search/*`, `/teacher/rank-order/*`, `/teacher/short-answer/*`, `/teacher/combo/*` | 1. Как настроить шкалу оценок? (`gradingScale`)<br>2. Как поделиться заданием? (`shareLink`)<br>3. Сохраняются ли результаты? (`resultsPrivacy`) |
| `teacher` | `/teacher`, `/teacher/create`, `/teacher/ai`, `/teacher/settings` | 1. Как создать первое задание? (`createActivity`)<br>2. Как поделиться заданием? (`shareLink`)<br>3. Сохраняются ли результаты? (`resultsPrivacy`) |
| `library` | `/library`, `/library/:group` (кроме `/library/quiz/*`) | 1. Как взять задание себе? (`libraryTake`)<br>2. Как настроить шкалу оценок? (`gradingScale`)<br>3. Сохраняются ли результаты? (`resultsPrivacy`) |
| `auth` | `/auth/*` (`login`, `register`, `verify-email`, `callback`, `link-google`, `forgot`, `reset-password`, `account-deleted`) | 1. Нужен ли аккаунт учащемуся? (`authStudentNoAccount`)<br>2. Как войти учителю? (`authHowToSignIn`)<br>3. Забыли пароль? (`authForgotPassword`) |
| `home` | `/` , `/games/:slug`, и фоллбэк для прочих маршрутов | 1. С чего начать учителю? (`createActivity`)<br>2. Как настроить шкалу оценок? (`gradingScale`)<br>3. Сохраняются ли результаты? (`resultsPrivacy`) |

> Примечание: поиск из поля «Задай вопрос Нату» ищет по **всей** базе знаний (все статьи), отдавая приоритет статьям текущего контекста при равном счёте совпадений.

## i18n Structure (`natAssistant`)

Храним `keywords` как строку через запятую (например, `'шкал, оцен, балл, процент, своя'`), чтобы:
1. Гарантированно проходить проверку `type Messages = typeof ru` во всех 4 локалях при разном числе ключевых слов.
2. Читать через обычный `t(...)` без проблем AST/proxy у `tm()` в production-сборке `vue-i18n`.

```ts
natAssistant: {
  launcherLabel: 'Спросить',
  launcherAria: 'Открыть помощника Ната',
  closeAria: 'Закрыть помощника',
  resetButton: '← Все вопросы',
  greetingTitle: 'Привет, я Нат!',
  inputPlaceholder: 'Задай вопрос Нату',
  sendAria: 'Отправить вопрос',
  typingAria: 'Нат печатает ответ',
  fallbackAnswer: 'Пока я знаю ответы на частые вопросы про шкалы оценок, ссылки для учащихся и создание заданий — выбери один из чипсов ниже или переформулируй вопрос.',
  contextSub: {
    home: 'Чем я могу помочь? Расскажу, как устроен Nataskium.',
    library: 'Подскажу, как выбрать и взять себе готовое задание.',
    play: 'Привет! Подскажу, как пройти это задание.',
    editor: 'Чем я могу помочь на странице редактора?',
    teacher: 'Чем я могу помочь в кабинете учителя?',
    auth: 'Подскажу по входу и регистрации учителя.',
  },
  articles: {
    gradingScale: { chip: '...', title: '...', answer: '...', keywords: '...' },
    shareLink: { ... },
    resultsPrivacy: { ... },
    createActivity: { ... },
    libraryTake: { ... },
    playRegistration: { ... },
    playSpeed: { ... },
    playRetry: { ... },
    authStudentNoAccount: { ... },
    authHowToSignIn: { ... },
    authForgotPassword: { ... },
  },
}
```

## Steps

### 1. Глобальные CSS-переменные и z-index [small]
- В `apps/web/src/assets/styles/global.scss`:
  - Добавить `--rgb-blue-light: 147 176 249;` рядом с `--rgb-blue`.
  - Встроить `--z-nat-assistant-launcher` и `--z-nat-assistant-overlay` в каскад `--z-*`.

### 2. Переиспользуемый примитив плоского Ната в `shared` [small]
- Создать `apps/web/src/shared/lib/useNatEyes.ts` (именованные константы таймингов, `useOffscreenPause`, `prefers-reduced-motion`, `triggerHappy`, полная очистка таймеров в `onBeforeUnmount`).
- Создать `apps/web/src/shared/ui/NatBadgeIcon.vue` (плоский SVG фавиконки `#93B0F9` + `#FFFFFF`, `aria-hidden="true"`, без свечения, `defineExpose({ triggerHappy })`).
- Экспортировать оба в `shared/lib/index.ts` и `shared/ui/index.ts`.

### 3. База знаний и контекстный матчинг [small]
- Создать `apps/web/src/widgets/nat-assistant/types.ts` и `knowledgeBase.ts`.
- Реализовать `stripLocalePrefix`, `resolveAssistantContext`, `ASSISTANT_ARTICLES`, `findAssistantAnswer` (нормализация `ё → е`, нижний регистр, удаление пунктуации, токенизация/подстроки по ключевым словам + заголовку + чипсу, буст совпадениям из текущего контекста).

### 4. Локализация (4 языка) [medium]
- Добавить раздел `natAssistant` в `ru.ts` (проверить «учащийся» и «страница задания»), затем в `en.ts`, `de.ts` («Sie» для учителя), `fr.ts` («vous» + `\u00a0` перед `: ? !`).
- Помнить: после правки локалей для проверки в браузере нужен `docker restart nataskium-web-1`.

### 5. Логика виджета (`useNatAssistant.ts`) [medium]
- Состояние: `isOpen`, `messages`, `isTyping`, `inputText`, `currentContext`, `contextArticles`.
- Методы: `open()`, `close()`, `pickArticle(id)`, `submitQuestion()`, `resetDialog()`.
- Индикатор «3 точки» с именованными константами (`TYPING_APPEAR_DELAY_MS = 110`, `REPLY_DELAY_MS = 480`), сброс таймеров при `resetDialog()`, `close()`, смене маршрута и `onBeforeUnmount`; при `prefers-reduced-motion: reduce` — мгновенный ответ.
- Побочные эффекты (по паттерну `AppHeader.vue`): `lockPageScroll`, `Escape` + `Tab` focus-trap, возврат фокуса на кнопку вызова (`focus({ preventScroll: true })`), автоскролл ленты сообщений вниз (`nextTick`), автозакрытие и сброс диалога при смене `route.fullPath`.

### 6. Компонент `NatAssistant.vue` и экспорт [medium]
- Сверстать строго по чистовому макету `.claude/design/nat-assistant/floating-nat.html`, mobile-first (375 px, **без** `@include tablet` / `@include desktop`), BEM-нотация в `<style scoped lang="scss">`.
- Свёрнутая кнопка `.nat-assistant__launcher`:
  - `position: fixed; right: 16px; bottom: 0; z-index: var(--z-nat-assistant-launcher);`
  - Цвета фавиконки (`background: var(--color-text)`, `border: 1.5px solid rgb(var(--rgb-blue-light) / 0.35)`, `border-bottom: none`, `border-radius: 26px 26px 0 0`), `padding-bottom: calc(9px + env(safe-area-inset-bottom, 0px))`.
  - Hover-эффект строго внутри `@media (hover: hover)` (чтобы не залипал на мобильных).
  - При открытии оверлея кнопка плавно уезжает вниз (`opacity: 0; transform: translateY(24px); pointer-events: none;`), анимация глаз внутри неё ставится на паузу (`:paused="isOpen"`).
- Оверлей `.nat-assistant__overlay`:
  - `position: fixed; inset: 0; z-index: var(--z-nat-assistant-overlay);`
  - `role="dialog"`, `aria-modal="true"`, `:aria-labelledby="titleId"`, `:inert="!isOpen"`.
  - Круговая волна `clip-path: circle(0% at 88% 95%)` → `circle(150% at 88% 95%)`.
  - Пружинный вылет Ната по дуге + `natGentleFloat` + вспышка улыбки (`heroNat.triggerHappy(950)`) при открытии и при ответе.
  - Выдувание приветственного облачка, лента сообщений (`aria-live="polite"`, `overscroll-behavior: contain`), каскад чипсов (`--i`), выезд капсулы ввода (`padding-bottom` с учётом `env(safe-area-inset-bottom)`).
  - Полный `@media (prefers-reduced-motion: reduce)` блок.
- Создать `apps/web/src/widgets/nat-assistant/index.ts`.

### 7. Подключение в `app.vue` [small]
- Смонтировать `<NatAssistant />` в `apps/web/app/app.vue` после `<NuxtLayout>...</NuxtLayout>`.
- Проверить, что SSR-рендеринг публичных страниц (`/`, `/games/:slug`) не вызывает hydration mismatch (все DOM-зависимые вызовы `window.matchMedia`, `document.addEventListener`, `IntersectionObserver` — строго в `onMounted` / обработчиках событий).

### 8. Проверка (по сигналу пользователя) [small]
- `npm run lint` и `npm run typecheck` в `apps/web`.
- Визуальная проверка на 375 px в браузере:
  - Главная `/`, библиотека `/library`, страница задания `/play/:token`, кабинет/редактор `/teacher/...`, вход `/auth/login`.
  - Открытие/закрытие (крестик, вуаль, `Escape`), анимация волны/вылета/чипсов/точек, ввод вопроса + фоллбэк, `← Все вопросы`.
  - Проверка, что мобильное меню `AppHeader` перекрывает свёрнутую кнопку и не конфликтует с оверлеем; на `/play/:token` кнопка не перекрывает критичные кнопки ответа/навигации.
  - Проверка `prefers-reduced-motion: reduce`.
- Unit-тесты `knowledgeBase.test.ts` и `NatAssistant.test.ts` (запуск с разрешения пользователя).

## Risks & Edge Cases
- **Перекрытие на `/play/:token`:** на мобильном (375 px) в некоторых типах игр (сопоставление, заполнение пропусков) внизу экрана есть фиксированный лоток (`--z-matching-tray`, `--z-fill-blanks-tray`) или кнопки управления (`--z-player-controls`). Свёрнутая кнопка ~66×64 px справа снизу может частично перекрывать правый край лотка/футера — нужно обязательно проверить визуально на `/play/:token` и при необходимости скорректировать компактность или отступ.
- **Мобильная виртуальная клавиатура (iOS Safari / Android Chrome):** при фокусе на `<input>` в нижней капсуле высота viewport уменьшается; использование `position: fixed; inset: 0;` + `flex: 1` / `min-height: 0` для `.feed` и `overscroll-behavior: contain` предотвращает уход поля ввода за пределы экрана.
- **SSR и гидратация:** на публичных SSR-страницах (`/`, `/games/:slug`) начальное состояние строго `isOpen = false`, `messages = []`, без использования `Math.random()` или `window` в `setup` до `onMounted`.
- **Быстрые повторные клики / закрытие во время «3 точек»:** если пользователь нажимает чипс, а затем сразу «← Все вопросы» или закрывает виджет, отложенные `setTimeout` обязаны отменяться, иначе ответ появится «из ниоткуда» или продублируется.
- **Конфликт `lockPageScroll` с `AppHeader`:** и `AppHeader`, и `NatAssistant` управляют `document.documentElement.style.overflow`. Поскольку свёрнутая кнопка лежит ниже шторки `AppHeader`, одновременно открыть оба элемента нельзя, но в `onBeforeUnmount` и при закрытии нужно корректно сбрасывать `overflow = ''`.
- **Смена языка на лету:** при переключении локали тексты чипсов и приветствия обновляются реактивно через `t()`; старая лента сбрасывается при смене `route.fullPath` (так как переключение языка меняет URL-префикс).

## Open Questions
1. Нужен ли виджет «Нат-помощник» также на странице ошибок `apps/web/app/error.vue` (404 / 5xx), или достаточно `app.vue`?
2. На `/play/:token` для игр с нижним лотком (`matching`, `fill-blanks`) — оставляем кнопку «Спросить» всегда в правом нижнем углу (`bottom: 0; right: 16px`), как в макете, и проверяем визуально на реальных играх?
