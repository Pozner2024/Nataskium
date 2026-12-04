# План реализации типа задания «Анаграмма» (`anagram`)

## Цель
Добавить новый тип обучающего задания «Анаграмма» (`anagram`) через все слои Nataskium: `@nataskium/shared`, PostgreSQL/Prisma, Hono API (CRUD, `/api/play`, `/api/library`, `/api/ai`), Nuxt/FSD фронтенд (редактор учителя, страница задания с адаптацией под мобильный/планшет/десктоп, кабинет, библиотека, AI-генерация) и 4 локали (`ru`, `en`, `de`, `fr`).

## Конвенция именования
- `ACTIVITY_KINDS` и `quizzes.type`: `'anagram'` (`ANAGRAM_ACTIVITY`)
- URL-slug: `anagram` (`/games/anagram`, `/teacher/anagram/new`, `/teacher/anagram/[id]`)
- API: `/api/anagram`, `/api/play/:shareToken/anagram/...`, `/api/library/play/:number/anagram/...`
- Backend: `apps/api/src/features/anagram/`
- Frontend: `entities/anagram`, `widgets/anagram-editor`, `widgets/anagram-play`, `pages/AnagramEditorPage.vue`

## Структура данных и безопасность
- В `quizzes.questions` (JSON): массив `Array<{ word: string; hint: string }>`.
- Миграция БД: обновить `quizzes_type_check` (добавить `'anagram'`) и добавить `quizzes_anagram_questions_check`.
- `GET /api/play/:shareToken` (`.strict()`) отдаёт перемешанные сервером буквы (`letters: string[]`, гарантированно отличающиеся от исходного порядка, если в слове > 1 уникальной буквы) и `hint: string`, **без исходного `word`**.
- `toActivityThumbnail` отдаёт только перемешанные буквы первого слова (или его длину/подсказку), без исходного слова.
- Оценка считается на сервере строго по проценту правильно собранных слов (`summarizeQuiz`).

## Этапы
1. Shared-схемы и роуты (`packages/shared/schemas/anagram.ts`, `activity.ts`, `playActivity.ts`, `library.ts`, `ai.ts`, `routes/*`).
2. Миграция БД (`add_anagram_type`).
3. Backend: CRUD `/api/anagram`, Play (`/check` и/или `/finish`), Library, Thumbnails, `app.ts`.
4. Backend: AI-генерация (`buildActivityPrompt.ts`, `parseActivityOutput.ts`).
5. Frontend: `entities/anagram`, `entities/activity`, `ActivitySettings`, `useMyActivities`, `TeacherAiPage`, 4 локали (`ru`, `en`, `de`, `fr`).
6. Frontend: редактор `widgets/anagram-editor` + роуты.
7. Frontend: страница задания `widgets/anagram-play` (drag-and-drop + тап, адаптация телефон/планшет/десктоп) + `PlayPage.vue`.
8. Unit-тесты, `lint`, `typecheck`, `npm audit`, `code-reviewer`.
