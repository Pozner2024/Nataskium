# Единая карточка обложки: план

> Выполнять по задачам, отмечая шаги (superpowers:executing-plans или subagent-driven-development).

**Цель:** на стартовом экране все темы показывают одну и ту же карточку, различаются только цвета; на компьютере она крупнее.

**Подход:** цвета тем — данные в `entities/intro-theme/coverPalette.ts`, каркас — новый `CoverCard.vue` рядом с `IntroPlayer.vue`. Из `IntroPlayer.vue` уходят разметка карточки и правила карточки, свои у каждой темы.

**Стек:** Vue 3 / Nuxt 4, TypeScript, SCSS, Vitest, Playwright. Новых зависимостей нет.

**Решение:** `docs/adr/0033-unified-cover-card.md`. **Макет:** `.claude/design/cover-unified.html`.

## Общие ограничения

- Каркас: рамка 2px, `var(--radius-xl)`, фон `rgb(var(--cover-tint) / 0.6)`, `backdrop-filter: blur(3px)`, тень `0 16px 44px rgb(0 0 0 / 0.28)`.
- Размеры шрифта и скругления — только из `global.scss`; адаптация — только миксинами `breakpoints.module`.
- Имена классов `intro-player__console`, `__type`, `__title`, `__hint`, `__start-button`, `__rules-link` сохранить: на них держатся готовые тесты. Готовые тесты не переписывать; если тест противоречит решению — остановиться и спросить.
- `backdrop-filter` только на карточке, не на корне и не на слоте игры (комментарий у `.intro-player`).
- Не трогать: интро-анимации, карточку вопроса `EntranceCard`, превью тем `IntroThemePreview`, переменные `--g-*` (их использует игра).
- Коммит — только по просьбе пользователя, одним разом в конце; перед ним `npm audit`, весь `npm test` и `code-reviewer`. Утверждение плана разрешает запускать указанные в нём тесты.

## На что смотреть при проверке

1. Название в 48px на невысоком ноутбуке (1366×768): «Начать» видна без прокрутки.
2. Длинное слово без пробелов в названии: уменьшается или переносится, за карточку не выходит.
3. Телефон на боку: «Начать» видна, карточка не заходит под «Пропустить» и кнопку экрана.
4. Нет темы или неизвестный ключ: цвета темы по умолчанию, карточка не прозрачная.
5. Картинка обрезана иначе, чем в макете: текст читается (контраст от 4,5).

---

## Задача 1. Цвета обложек

**Файлы:** создать `apps/web/src/entities/intro-theme/coverPalette.ts` и `coverPalette.test.ts`; изменить `index.ts` того же слайса.

**Даёт:**
```ts
export type CoverPalette = {
  tint: string // каналы «r g b» для rgb(var(--cover-tint) / alpha)
  line: string; text: string; muted: string
  badge: string; badgeText: string; button: string; buttonText: string
}
export function findCoverPalette(key: unknown): CoverPalette // ключ разбирает findTheme
```
Внутри — `const COVER_PALETTES: Record<IntroThemeKey, CoverPalette>`.

| Ключ темы | tint | line | text | muted | badge | badgeText | button | buttonText |
|---|---|---|---|---|---|---|---|---|
| `stereometry` | 243 239 239 | #a79cc0 | #242744 | #33365a | #ffd3a6 | #242744 | #bfe6cf | #242744 |
| `cube` | 6 8 18 | #d8b87d | #ffffff | #f1f3f8 | #c9d3e6 | #131927 | #ffc65c | #131927 |
| `nataskium-night` | 23 27 58 | #4573f4 | #ffffff | #f1f3fb | #e98d34 | #1a2140 | #7cc858 | #1a2140 |
| `nataskium-day` | 250 251 254 | #4573f4 | #1a2140 | #2b3154 | #e98d34 | #1a2140 | #7cc858 | #1a2140 |
| `probability-light` | 248 248 248 | #8d9099 | #141518 | #2c2f3a | #d3d5dc | #141518 | #141518 | #ffffff |
| `probability-dark` | 30 32 34 | #85878c | #f5f6f8 | #f0f1f3 | #4a4d55 | #ffffff | #ffffff | #141518 |
| `mechanics` | 17 23 36 | #a08a6e | #f4f3f1 | #f4f0ea | #c3c8d0 | #17181b | #ffd6a3 | #17181b |
| `nature-of-light` | 13 14 17 | #85878c | #ffffff | #f1f1f4 | #cdb8ff | #17142a | #ffffff | #141518 |
| `matrix` | 8 34 25 | #5aa585 | #ffffff | #eafaf3 | #1f7454 | #ffffff | #c3ffe5 | #04291f |
| `sands-of-time` | 34 28 20 | #a88c62 | #f6eedf | #f8f1e4 | #9c4c2a | #ffffff | #e6c48c | #231b13 |
| `crystallization` | 22 28 34 | #7f95b8 | #eaf1fc | #eef4fd | #2f5fa8 | #ffffff | #b9d3f7 | #0f1a2e |
| `universe` | 9 16 30 | #7f9cc4 | #ffffff | #f0f4fb | #ffdcae | #101d32 | #d3ecff | #101d32 |
| `beyond-the-page` | 34 23 18 | #b39f80 | #ffffff | #f6f1ea | #8e2f2a | #ffffff | #f5e8d1 | #0c1625 |

- [ ] **Шаг 1. Тест.** Для каждого ключа `introThemeKeySchema.options`:
  - `tint` подходит под `/^\d{1,3} \d{1,3} \d{1,3}$/`, остальные поля — под `/^#[0-9a-f]{6}$/`;
  - контраст `badgeText`/`badge`, `buttonText`/`button`, `text`/`tint`, `muted`/`tint` не ниже 4.5 (формула WCAG прямо в тесте);
  - `badge !== button`.

  И отдельно: `findCoverPalette(undefined)` и `findCoverPalette('нет такой')` равны `findCoverPalette(DEFAULT_INTRO_THEME_KEY)`.
- [ ] **Шаг 2.** `npx vitest run src/entities/intro-theme/coverPalette.test.ts` в `apps/web` — падает: модуля нет.
- [ ] **Шаг 3.** Написать модуль по таблице, экспортировать `findCoverPalette` и тип `CoverPalette` из `index.ts`.
- [ ] **Шаг 4.** Та же команда — проходит.

## Задача 2. Каркас и подключение

**Файлы:** создать `apps/web/src/widgets/intro-player/CoverCard.vue` и `coverCard.nuxt.test.ts`; изменить `IntroPlayer.vue`.

**Берёт:** `findCoverPalette` из задачи 1.

**Даёт:**
```ts
defineProps<{
  introTheme: string | null
  typeLabel: string; title: string; hint: string
  startLabel: string; rulesLabel: string
  hasRules: boolean
}>()
defineEmits<{ start: []; rules: [] }>()
```
Корень — `.intro-player__console`; цвета приходят в `:style` переменными `--cover-tint`, `--cover-line`, `--cover-text`, `--cover-muted`, `--cover-badge`, `--cover-badge-text`, `--cover-button`, `--cover-button-text`. Если `introTheme` нет, добавляется класс `intro-player__console--scrim` (плотность фона 0.85).

- [ ] **Шаг 1. Тест** `coverCard.nuxt.test.ts`:
  - тема `cube`: у корня `--cover-button` равна `#ffc65c`, класса `--scrim` нет;
  - `introTheme: null`: класс `--scrim` есть, `--cover-button` равна `#7cc858`;
  - `beyond-the-page`: тип, название и подсказка есть в разметке;
  - `hasRules: false` — `.intro-player__rules-link` нет; `true` — клик даёт событие `rules`;
  - клик по `.intro-player__start-button` даёт `start`; у кнопки одна иконка, `.intro-player__start-arrow`;
  - `.intro-player__dots` нет ни у `nataskium-night`, ни без темы.
- [ ] **Шаг 2.** `npx vitest run src/widgets/intro-player/coverCard.nuxt.test.ts` — падает: компонента нет.
- [ ] **Шаг 3. Компонент.** Перенести из `IntroPlayer.vue` разметку карточки, расчёт `titleWordUnits` с константами `LONG_TITLE_LENGTH` и `TITLE_GLYPH_WIDTH_FACTOR`, базовые стили карточки. Формулу размера названия (`max(18px, min(…, 100cqi / …))`) сохранить. Размеры:

| | Телефон и планшет | Компьютер (`desktop`) | Телефон на боку |
|---|---|---|---|
| Ширина | вся / до 560px | до 760px | `min(460px, calc(100% - 250px))`, слева |
| Поля | 20px 20px 16px / 24px 28px 20px | 36px 44px 24px | 10px 20px |
| Название / длинное | 26 / 20px | 48 / 32px | 20 / 20px |
| Тип | `--text-m` | `--text-l` | `--text-s` |
| Подсказка | `--text-l` | `--text-2xl` | `--text-l` |
| Кнопка: высота, шрифт | 64px, `--text-xl` | 72px, `--text-2xl` | 52px, `--text-xl` |

  Кнопка: Onest 700, без `text-transform`, `var(--radius-m)`. Наведение и нажатие — внутренняя тень `color-mix(in srgb, currentcolor 8%, transparent)` и `14%`: подходит и тёмным, и светлым кнопкам. Фокус — `var(--g-focus)`. При `prefers-reduced-motion` без переходов и сжатия.
- [ ] **Шаг 4. `IntroPlayer.vue`.** Поставить `<CoverCard>` в `.intro-player__start` (`@start="start"`, `@rules="rulesOpen = true"`, `:has-rules="rules.length > 0"`). Удалить:
  - перенесённые разметку, расчёты и базовые стили карточки;
  - правила `__console`, `__type`, `__title`, `__hint`, `__start-button`, `__dots` и `__rules-link` внутри блоков тем (`universe`, `beyond-the-page`, `cube`, `sands-of-time`, `crystallization`, `matrix`, `mechanics`, `nature-of-light`, `probability-start`, `stereometry-start`);
  - ставшие ненужными `--probability-card-*`, `--probability-badge-*`, `--probability-btn-*`.

  Оставить `hasStartScrim` («Пропустить» и кнопки), `__cover-backdrop`, подложки `__skip` и `__control` у «За пределами страницы».
- [ ] **Шаг 5.** `npx vitest run src/widgets/intro-player src/pages src/entities/intro-theme` — проходит, готовые тесты не изменены.
- [ ] **Шаг 6.** `npm run lint` и `npm run typecheck` в корне — без ошибок.

## Задача 3. Проверка в браузере

**Файлы:** создать `apps/web/tests/e2e/coverCard.spec.ts` (ответ API подменить, как в `numberThemesIntro.spec.ts`).

- [ ] **Шаг 1. Тесты,** по всем 13 темам:
  - проект `desktop`, 1440×900: рамка `2px`, ширина карточки 760px, название «Столицы Европы» — `48px`, центр карточки совпадает с центром проигрывателя по горизонтали (±1px);
  - `desktop`, 1366×768, название из 60+ знаков: «Начать» `toBeInViewport({ ratio: 1 })`;
  - `phone`, 375×812: название `26px`, «Начать» видна, горизонтальной прокрутки нет;
  - `phone`, 740×360: «Начать» видна, прямоугольники карточки, «Пропустить» и кнопки экрана не пересекаются;
  - одна тема, слово из 40 букв без пробелов: `scrollWidth` карточки не больше `clientWidth`.
- [ ] **Шаг 2.** `npx playwright test coverCard landscapePhone numberThemesIntro mechanicsIntro natureOfLightIntro` в `apps/web` — проходит. На этом сервере Chromium нужны системные библиотеки (`LD_LIBRARY_PATH`) и шрифт (`FONTCONFIG_FILE`).
- [ ] **Шаг 3. Контраст.** Снять обложку 13 тем на 1440×900, 768×1024, 375×812 с коротким и длинным названием, текст скрыть и найти худший пиксель под каждой надписью. Везде не ниже 4,5. Где ниже — затемнить (в светлой теме осветлить) `tint` этой темы в `coverPalette.ts`; плотность и размытие общие, их не менять.
- [ ] **Шаг 4.** Показать пользователю снимки компьютера и телефона. После одобрения предложить коммит `Feat: unify intro cover card across themes` в отдельной ветке.
