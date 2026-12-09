# Дизайн-план адаптации главной страницы (`/`)

Адаптация под планшеты (`@include tablet`, `>= 768px`) и компьютеры (`@include desktop`, `>= 1200px`) по принципу mobile-first. Базовая мобильная вёрстка (`375px`) сохраняется без изменений.

---

## 1. Единая сетка, контейнер и вертикальный ритм

### Переменные и миксины

В `apps/web/src/assets/styles/global.scss`:

- `--gutter`: `20px` (mobile) → `32px` (`@include tablet`) → `40px` (`@include desktop`).
- `--container-max: 1120px` — при `1200px` ширине окна и `--gutter: 40px` доступная ширина контента составляет ровно `1120px` (бесшовный переход без скачка).

В `apps/web/src/assets/styles/mixins.scss`:

- Новый `@mixin container`:
  ```scss
  @mixin container {
    width: 100%;
    max-width: var(--container-max);
    margin-inline: auto;
  }
  ```
- Обновлённый `@mixin section`:
  - mobile: `padding: 8px var(--gutter) 48px; gap: 24px;`
  - `@include tablet`: `padding: 24px var(--gutter) 64px; gap: 32px;`
  - `@include desktop`: `padding: 32px var(--gutter) 88px; gap: 40px;`
- Адаптивная типографика в `@mixin section-title`:
  - mobile: `font-size: 26px; line-height: 1.2;`
  - `@include tablet`: `font-size: 32px; line-height: 1.18;`
  - `@include desktop`: `font-size: 36px; line-height: 1.15;`
- `@mixin body-text` оставляем `16px / 1.5` (он используется и в плотных формах кабинета учителя); в секциях главной на `@include desktop` допустимо поднимать текст описаний до `17px / 1.55`.

### Принцип full-bleed для узора платы (`board-zones` и `PcbGlow`)

Во всех секциях главной (`HomeHero`, `HowItWorks`, `WhyUs`, `HowToStart`, `GameTypes`) узор платы (`@include board-zones(...)`) и интерактивный шлейф `<PcbGlow />` привязаны к корневому `<section data-pcb>`.

- Корневой `<section>` остаётся **на всю ширину экрана** (`width: 100%`), чтобы узор платы не обрывался резкой вертикальной линией на экранах `1440px`–`1920px`.
- Всё содержимое секции оборачивается во внутренний блок `.__inner` с `@include container`.
- Зоны `board-zones` на `desktop` при необходимости слегка расширяются/смягчаются, чтобы узор не «прилипал» только к самым углам 1920px-экрана, но оставался деликатным фоном (`opacity: 0.18`).

---

## 2. Разбор секций главной страницы

### 2.1. `HomeHero` (`apps/web/src/widgets/home-hero/HomeHero.vue`)

**Сейчас (mobile):**
- Вертикальный стек: `h1` (`Unbounded`, `32px`, волна под `titleMark`) → `NatStudy` (`--nat-unit: 0.34px`, ~`289×148px`) → 3 пункта `.home-hero__points` → двойная пилюля CTA `.home-hero__actions` столбиком.

**Tablet (`>= 768px`):**
- Внутренняя сетка `.home-hero__inner`: `display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); column-gap: 32px; row-gap: 24px; align-items: center;`.
- `h1.home-hero__title`: `grid-column: 1 / -1` (во всю ширину сверху), `font-size: 40px`, `margin-bottom: 8px`. Это гарантирует, что широкие строки `Unbounded` на немецком (`Leicht unterrichten, lernen mit Spaß`) и французском (`Enseigner facilement, apprendre en s'amusant`) не развалятся на 4 строки.
- Слева (колонка 1): `.home-hero__points` (`gap: 18px`) и под ними `.home-hero__actions`.
- Справа (колонка 2): `.home-hero__nat` (`--nat-unit: 0.44px` → `~374×191px`, `margin-bottom: 0`).
- `.home-hero__actions`: переходит в горизонтальный ряд (`flex-direction: row; width: fit-content; max-width: 100%;`), кнопки с `width: auto; min-width: 180px; padding: 12px 22px;`. На `tablet` (если места в левой колонке ~380px не хватает под две длинные кнопки DE/FR) — `grid-column: 1 / -1` или `flex-wrap: wrap`, чтобы кнопки не сжимались в 3 строки.
- Отступы секции: `padding: 40px var(--gutter) 64px`.

**Desktop (`>= 1200px`):**
- Классический **split-hero** в 2 колонки: `grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); column-gap: 48px; align-items: center;`.
- Левая колонка: `h1` (`font-size: 44px`, естественно по ширине колонки ~`580px`) → `.home-hero__points` (`font-size: 17px`, `max-width: 540px`) → `.home-hero__actions` в один ряд (`flex-direction: row; width: fit-content;`).
- Правая колонка: `.home-hero__nat` занимает всю высоту правой колонки (`grid-row: 1 / 4; grid-column: 2;`), `--nat-unit: 0.58px` (`~493×252px`, крупный выразительный акцент, не обрезается по краям).
- Волна `.home-hero__title-wave`: на `tablet`/`desktop` `bottom: -14px; height: 14px; stroke-width: 5px;`, чтобы сохранять пропорцию к более крупному `h1`.
- Отступы секции: `padding: 56px var(--gutter) 80px`.

**Длинные переводы (DE/FR/EN/RU):**
- В `Unbounded` при `44px` самая длинная строка `Enseigner facilement,` (21 символ) и `apprendre en s'amusant` (22 символа) потребует ~580–620px; если колонка 1 равна `minmax(0, 1.15fr)` (~610px при 1120px), текст ложится в 2–3 аккуратные строки. Достаточный `margin-bottom: 28px` у заголовка защищает от наезда оранжевой волны на первый пункт.
- Кнопки CTA без `white-space: nowrap`, с `line-height: 1.25` — длинные `Créer une activité gratuitement` / `Aufgabe kostenlos erstellen` переносятся мягко, не ломая пилюлю.

---

### 2.2. `HowItWorks` (`apps/web/src/widgets/how-it-works/HowItWorks.vue`)

**Сейчас (mobile):**
- Заголовок → `<article>` «Учителя и репетиторы» → `<article>` «Учащиеся и студенты» (внутри него вложен `<NatStudents compact />`, `--nat-unit: 0.34px`, ~`267×150px`).

**Проблема при адаптации:**
- Поскольку `<NatStudents compact />` лежит внутри второго `<article>`, при постановке двух `<article>` рядом правая колонка окажется выше на 180–230px и нарушит визуальный баланс.

**Решение в разметке (без поломки mobile):**
- Выносим `.how-it-works__nat` на один уровень с `.how-it-works__role` внутри `.how-it-works__grid` (внутри `.how-it-works__inner`).
- На mobile `.how-it-works__grid` — flex-колонка; порядок через `order` сохраняет 100% текущий мобильный вид: «Учителя» (`order: 1`) → `NatStudents` (`order: 2`) → «Учащиеся» (`order: 3`).

**Tablet (`>= 768px`):**
- `.how-it-works__grid`: `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px;`.
- `.how-it-works__nat`: `grid-column: 1 / -1; order: 0; margin: 0;` — два Ната за ноутбуками по центру над карточками, `--nat-unit: 0.44px` (`~345×194px`).
- Обе роли `.how-it-works__role` оформляются как равнозначные карточки с `@include card-surface`, `border-radius: 24px; padding: 24px;` (на mobile остаются без карточек, как сейчас).
- `.how-it-works__role-title`: `font-size: 20px`.

**Desktop (`>= 1200px`):**
- Две карточки ролей рядом (`gap: 32px; padding: 32px;`), текст `17px / 1.55`.
- `NatStudents` сверху по центру с `--nat-unit: 0.52px` (`~408×229px`) — визуально объединяет обе аудитории (учителей и учащихся).

**Длинные переводы:**
- `Lehrkräfte und Nachhilfelehrer` (DE) и `Enseignants et professeurs particuliers` (FR) в `Unbounded` `20px` при ширине карточки ~`340px` (tablet) / `544px` (desktop) аккуратно переносятся на 2 строки; цветная точка `::before` выравнивается по центру первой строки (`align-items: flex-start; margin-top: 7px;` вместо `center`, чтобы при переносе заголовка на 2 строки точка не «съезжала» между строками).

---

### 2.3. `WhyUs` (`apps/web/src/widgets/why-us/WhyUs.vue`)

**Сейчас (mobile):**
- Заголовок → `<NatMusic compact />` (`--nat-unit: 0.34px`, ~`204×129px`) → список из 5 пунктов с зелёными галочками.

**Tablet (`>= 768px`):**
- Двухколоночная композиция внутри `.why-us__inner` (**Нат слева, список справа** — создаёт чередование с Hero, где Нат справа, и решает проблему нечётного числа из 5 пунктов):
  - `display: grid; grid-template-columns: minmax(240px, 0.75fr) minmax(0, 1.25fr); column-gap: 36px; row-gap: 24px; align-items: start;`.
  - `.why-us__title`: `grid-column: 1 / -1`.
  - `.why-us__nat`: колонка 1, `align-self: center`, `--nat-unit: 0.46px` (`~276×175px`).
  - `.why-us__list`: колонка 2, `gap: 20px`.

**Desktop (`>= 1200px`):**
- `grid-template-columns: minmax(340px, 0.85fr) minmax(0, 1.15fr); column-gap: 56px;`.
- `.why-us__nat`: `--nat-unit: 0.56px` (`~336×213px`), `align-self: center`.
- `.why-us__list`: `gap: 22px`, текст `17px / 1.55`, комфортная длина строки ~`62–68ch`.

---

### 2.4. `HowToStart` (`apps/web/src/widgets/how-to-start/HowToStart.vue`)

**Сейчас (mobile):**
- Заголовок → `<NatGear compact />` (`--nat-unit: 0.34px`, ~`207×170px`) → 3 шага с рукописными цифрами 1 (синий), 2 (тёмно-зелёный), 3 (тёмно-оранжевый).

**Основной вариант — горизонтальные 3 шага (`1 → 2 → 3`):**
- **Tablet (`>= 768px`):**
  - Верхняя строка (шапка секции): `display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 24px;` — слева заголовок, справа `NatGear` (`--nat-unit: 0.42px`, ~`256×210px`, `margin-top: 0`).
  - `.how-to-start__steps`: `display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px;`.
  - Каждый `.how-to-start__step`: карточка `@include card-surface`, `flex-direction: column; gap: 14px; padding: 20px; border-radius: 22px;`. Рукописная цифра `::before` увеличивается до `36px × 36px` сверху карточки.
- **Desktop (`>= 1200px`):**
  - `NatGear` в шапке секции: `--nat-unit: 0.50px` (`~305×250px`).
  - `.how-to-start__steps`: `gap: 24px`.
  - `.how-to-start__step`: `padding: 28px; font-size: 17px; line-height: 1.55;`, цифра `40px × 40px`.

**Альтернативный вариант (если пользователь предпочтёт единый зигзаг):**
- 2 колонки: слева заголовок + 3 шага списком, справа крупный `NatGear` (`--nat-unit: 0.54px`).

**Длинные переводы:**
- Все 3 шага — короткие (1 предложение, 60–90 символов в DE/FR). В 3 колонках на `768px` (~`220px` на карточку) это 3–4 строки, на `1200px` (~`357px`) — 2–3 строки. Карточки в CSS Grid автоматически выравниваются по высоте.

---

### 2.5. `GameTypes` (`apps/web/src/widgets/game-types/GameTypes.vue` + `GameTypeCard.vue`)

**Сейчас (mobile):**
- Заголовок, подзаголовок, список `GameTypeCard` в 1 колонку (`gap: 16px`), кнопка «Больше шаблонов» (показывает 3 из 12 игр, при раскрытии — все 12).
- `GameTypeCard`: `grid-template-columns: 96px minmax(0, 1fr); padding: 12px; border-radius: 22px;`.

**Tablet (`>= 768px`):**
- `.game-types__subtitle`: `max-width: 60ch`.
- `.game-types__list`: `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px;`. Ширина карточки `~344px` — совпадает с мобильной шириной `335px`, превью `96px` и текст смотрятся естественно.
- В `GameTypeCard.vue`: добавить `height: 100%;` (чтобы карточки в одном ряду сетки имели равную высоту при разной длине описаний в DE/FR).

**Desktop (`>= 1200px`):**
- `.game-types__list`: `grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px;`.
- Ширина карточки при контейнере `1120px`: `~360px`.
- 3 свёрнутые карточки = ровно **1 полный ряд**; все 12 раскрытых карточек = ровно **4 полных ряда** без «сирот».
- В `GameTypeCard.vue` на `desktop`: чуть просторнее `padding: 16px; gap: 16px;` (проверить, что не ломает сетку выбора типа у учителя).

---

## 3. Стыковка с layout-виджетами

| Виджет | Текущее состояние | Рекомендация для согласованности с главной |
| --- | --- | --- |
| **`AppHeader`** | `app-header__bar` на 100% ширины без `max-width`; бургер-меню на всех экранах; `--header-height: 68px` с `tablet`. | **В рамках текущей задачи:** не переделывать навигацию в горизонтальное меню (это отдельная задача), но выровнять внутренний контент `.app-header__bar` по `--container-max` (чтобы логотип и бургер стояли в линию с контентом главной на `1440px+`). |
| **`PreFooter`** | `.pre-footer__content` не ограничен по ширине; `NatBulb` фиксирован на `--nat-unit: 0.34px`. | **Точечно поправить:** `.pre-footer__content { @include container; max-width: 680px; }`, увеличить `padding-top` на `tablet`/`desktop` (`48px` / `64px`), масштабировать `NatBulb` (`--nat-unit: 0.44px` на `tablet`, `0.52px` на `desktop`). Градиент и звёзды остаются full-bleed. |
| **`AppFooter`** | `FooterCity` уже адаптирован (`min-width: 800px`, full-bleed); `FooterNav` (`1fr 1fr`) и `.app-footer__bottom` растягиваются на 100% без `max-width`. | **Точечно поправить:** ограничить внутреннюю ширину `FooterNav` и `.app-footer__bottom` через `--container-max` (сохраняя full-bleed `::before` с узором платы на `.app-footer__nav` и full-bleed `FooterCity`). |
| **`NatAssistant`** | Лаунчер `right: 16px; bottom: 0;`; оверлей на всю ширину экрана (`100vw`). | На главной лаунчер не мешает контенту; на `tablet`/`desktop` сдвинуть `right: 24px` / `32px`. Адаптацию самого оверлея (ограничение ширины чата `max-width: 480px–520px` или боковая панель) вынести в отдельную задачу. |

---

## 4. Сводная таблица масштабов Ната

| Секция | Компонент | ViewBox (Ш×В) | Mobile (`0.34px`) | Tablet | Desktop |
| --- | --- | --- | --- | --- | --- |
| `HomeHero` | `NatStudy` | `850 × 435` | `289 × 148px` | `0.44px` (`374 × 191px`) | `0.58px` (`493 × 252px`) |
| `HowItWorks` | `NatStudents compact` | `784 × 440` | `267 × 150px` | `0.44px` (`345 × 194px`) | `0.52px` (`408 × 229px`) |
| `WhyUs` | `NatMusic compact` | `600 × 380` | `204 × 129px` | `0.46px` (`276 × 175px`) | `0.56px` (`336 × 213px`) |
| `HowToStart` | `NatGear compact` | `610 × 500` | `207 × 170px` | `0.42px` (`256 × 210px`) | `0.50px` (`305 × 250px`) |
| `PreFooter` | `NatBulb` | `520 × 520` (ориент.) | `0.34px` | `0.44px` | `0.52px` |

---

## 5. Ключевые развилки (вопросы к пользователю)

1. **`HomeHero` на планшете (`768px`):**
   - **A (рекомендуемый):** заголовок `h1` во всю ширину сверху, под ним 2 колонки (пункты + CTA слева, `NatStudy` справа) — безопасно для длинных DE/FR заголовков в `Unbounded`.
   - **B:** сразу 2 колонки целиком (как на десктопе), с меньшим размером заголовка (`34px`–`36px`).

2. **`HowToStart` («Как начать»):**
   - **A (рекомендуемый):** 3 шага в горизонтальный ряд карточек (`1 → 2 → 3`), `NatGear` в шапке секции справа от заголовка — задаёт визуальное разнообразие и делает инструкцию мгновенно считываемой.
   - **B:** 2 колонки (шаги списком слева, крупный `NatGear` справа) — строгое чередование с `WhyUs`.

3. **`GameTypes` в свёрнутом состоянии на планшете (`768px`, 2 колонки):**
   - Сейчас по умолчанию показаны **3** игры (`quiz`, `crossword`, `wordsearch`). На десктопе (3 колонки) это ровно 1 ряд, а на планшете (2 колонки) остаётся пустая 4-я ячейка.
   - **A (рекомендуемый):** оставить 3 карточки в DOM (без JS-логики по брейкпоинту), но на `tablet` (`768px–1199px`) 3-ю карточку не растягивать, а поставить по центру (`grid-column: 1 / -1; max-width: calc(50% - 8px); justify-self: center;`) — чисто через CSS, без гидрационных проблем SSR.
   - **B:** показывать по умолчанию **6** карточек (3 ряда × 2 на `tablet`, 2 ряда × 3 на `desktop`).
   - **C:** показывать на `tablet` и `desktop` сразу все 12 карточек без кнопки «Больше шаблонов».
