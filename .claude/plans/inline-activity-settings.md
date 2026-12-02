# Plan: Inline Activity Settings in All 4 Editors

## Goal
Перенести настройки задания (`ActivitySettings`) с отдельного экрана (`store.view === 'settings'`) прямо внутрь формы каждого из 4 редакторов (под контентом задания, над статусом/ошибками и единственной кнопкой «Сохранить»), убрав автосохранение на клик, дублирующийся `GroupSelect` и блок «Ссылка на задание».

## Files to Modify
- `apps/web/src/features/activity-settings/types.ts` — убрать `group` из `ActivitySettingsValue`, удалить `SaveActivitySettings`.
- `apps/web/src/features/activity-settings/index.ts` — убрать экспорт `SaveActivitySettings` (экспорт `ActivitySettings`, `GroupSelect` и `ActivitySettingsValue` сохранить).
- `apps/web/src/features/activity-settings/ActivitySettings.vue` — убрать `GroupSelect`, убрать проп `save` и логику автосохранения/отката (`restoreFields`, `saveOrRestore`), перейти на `@update` (`emit('update', patch)`), добавить `watch` для синхронизации `isGradingOpen` при загрузке/сбросе и `defineExpose({ validate })` для валидации поля минут при сохранении формы.
- `apps/web/src/widgets/quiz-editor/store.ts` — удалить `EditorView` и состояние `view`.
- `apps/web/src/widgets/quiz-editor/QuizEditor.vue` — убрать ветку `store.view === 'settings'`, кнопку «Назад к вопросам», кнопку «Сохранить и открыть настройки →», `openSettings`, `beforeNavigate`; встроить секцию «Настройки» с `ActivitySettings` под кнопкой «+ Добавить вопрос», валидировать минуты в `save()`, сделать кнопку «Сохранить» главной акцентной, добавить `focusFirstError()`.
- `apps/web/src/widgets/matching-editor/store.ts` — удалить `EditorView` и состояние `view`.
- `apps/web/src/widgets/matching-editor/MatchingEditor.vue` — те же изменения для редактора сопоставления (`kind="matching"`).
- `apps/web/src/widgets/fill-blanks-editor/store.ts` — удалить `EditorView` и состояние `view`.
- `apps/web/src/widgets/fill-blanks-editor/FillBlanksEditor.vue` — те же изменения для редактора заполнения пропусков (`kind="fillblanks"`).
- `apps/web/src/widgets/true-false-editor/store.ts` — удалить `EditorView` и состояние `view`.
- `apps/web/src/widgets/true-false-editor/TrueFalseEditor.vue` — те же изменения для редактора «да/нет» (`kind="truefalse"`).
- `apps/web/src/shared/i18n/locales/ru.ts`, `en.ts`, `de.ts`, `fr.ts` — обновить `teacher.quizEditor.settings.title` («Настройки и ссылка» → «Настройки» и эквиваленты в `en`/`de`/`fr`), удалить неиспользуемые ключи.

## Files to Delete (требует подтверждения пользователя по AGENTS.md)
- `apps/web/src/widgets/quiz-editor/components/QuizSettings.vue`
- `apps/web/src/widgets/matching-editor/components/MatchingSettings.vue`
- `apps/web/src/widgets/fill-blanks-editor/components/FillBlanksSettings.vue`
- `apps/web/src/widgets/true-false-editor/components/TrueFalseSettings.vue`

## Affected Test Files (правит и запускает `tester` только по разрешению пользователя)
- `apps/web/src/features/activity-settings/activitySettings.nuxt.test.ts` — переписать с `save` / `#quiz-group` / откатов на `@update`, отсутствие `#quiz-group` и `validate()`.
- `apps/web/src/widgets/quiz-editor/quizEditor.nuxt.test.ts` — обновить тесты настроек, handover после создания (через `submit` формы вместо `.quiz-editor__settings`), убрать тест отката автосохранения, перевести блок «таймер в настройках» на локальное редактирование + `isDirty` + сохранение по `submit` + блокировку `submit` при невалидных минутах.
- `apps/web/src/widgets/matching-editor/matchingEditor.nuxt.test.ts` — заменить блок «откат настроек» на изменение настройки в форме + `isDirty` + сохранение по `submit`.
- `apps/web/src/widgets/fill-blanks-editor/fillBlanksEditor.nuxt.test.ts` — заменить тест «переключение на настройки и откат» на проверку встроенных настроек (`kind="fillblanks"`), `isDirty` и сохранения по `submit`.
- `apps/web/src/widgets/true-false-editor/trueFalseEditor.nuxt.test.ts` — заменить тест отката переключателя на изменение настройки в форме + `isDirty` + сохранение по `submit`.
- Unit-тесты сторов (`*/store.nuxt.test.ts`) `store.view` не используют — правок не требуют.

## Verification of References
- **Роуты и список заданий:** `packages/shared/routes/teacherPages.ts`, `app/pages/teacher/{quiz,matching,fill-blanks,true-false}/[id].vue`, `src/pages/*EditorPage.vue`, `widgets/my-activities/{ManageActivities.vue,MyActivities.vue,components/ActivityMenu.vue}` — нигде нет `view` или `?settings`, переходов напрямую в настройки нет. Роуты и страницы менять не нужно.
- **`GroupSelect` и `ActivitySettings`:** используются только в 4 редакторах. `GroupSelect` остаётся в `features/activity-settings/index.ts`, так как импортируется наверху формы каждого редактора; удаление `GroupSelect` из `ActivitySettings.vue` предотвращает дублирование `id="quiz-group"` в DOM.
- **Бэкенд / Prisma / `packages/shared`:** изменений не требуют — API уже принимает все поля настроек целиком в `POST`/`PATCH`.
- **Store:** все 4 `store.ts` остаются (нужны для состояния формы и `handoverId`), из них только убирается `view`.

## Steps

### 1. Git checkpoint (предложить пользователю) [small]
Затрагивается 15+ файлов, удаляются 4 компонента и меняется публичный API слайса `features/activity-settings`. Предложить пользователю сделать коммит-точку отката перед началом изменений.

### 2. Перевести `features/activity-settings` в режим обычных полей формы [medium]
- В `types.ts`: убрать `group: string` из `ActivitySettingsValue`, удалить `SaveActivitySettings`.
- В `index.ts`: убрать экспорт `SaveActivitySettings`.
- В `ActivitySettings.vue`:
  - Удалить импорт и тег `<GroupSelect />` и метод `chooseGroup`.
  - Заменить проп `save: SaveActivitySettings` на `defineEmits<{ update: [patch: Partial<ActivitySettingsValue>] }>()`.
  - Удалить `root` template ref, `restoreFields()`, `saveOrRestore()`.
  - Все обработчики (`setShowAnswers`, `toggleGrading`, `chooseScale`, `chooseTimerMode`, `chooseStyle`) синхронно вызывают `emit('update', ...)`.
  - Добавить `watch(() => props.settings.gradingScale, (scale) => { isGradingOpen.value = scale !== null })`.
  - Валидация поля минут: `onMinutesInput` (валидные сразу обновляют стор), `validate(): boolean` через `defineExpose({ validate })`, `@change` вызывает `validate()`, `watch` синхронизирует `minutesText` без сброса активного ввода.

### 3. Встроить настройки в 4 редактора и упростить сторы [large]
По одному редактору: `quiz-editor` → `matching-editor` → `fill-blanks-editor` → `true-false-editor`:
- В `store.ts`: удалить `EditorView`, `view`, сброс и экспорт `view`.
- В `*Editor.vue`:
  - Убрать `*Settings.vue`, ветку `store.view === 'settings'`, кнопку «Назад к …» и её стили.
  - Встроить секцию «Настройки» с `<ActivitySettings ref="settings" ... @update="updateSettings" />` под контентом задания (перед ошибками/статусом и кнопкой «Сохранить»).
  - В `save()` валидировать `settingsRef.value.validate()`, убрать `openSettings()` и `beforeNavigate`.
  - В `.{editor}__actions` оставить только кнопку «Сохранить», оформив её как основную акцентную (тёмно-синий фон + тень).
- Удалить 4 файла `*Settings.vue` (после подтверждения пользователя).

### 4. Обновить локали (4 языка) [small]
В `apps/web/src/shared/i18n/locales/{ru,en,de,fr}.ts`:
- Изменить `teacher.quizEditor.settings.title` (`'Настройки'` / `'Settings'` / `'Einstellungen'` / `'Paramètres'`).
- Удалить неиспользуемые ключи (`backTo*`, `settingsButton`, `settings.link`, `settings.preview`, `settings.autoSaved`).
- После правки локалей перезапустить `docker restart nataskium-web-1`.

### 5. Проверки и тесты (по разрешению пользователя) [medium]
- `lint` и `typecheck` в `apps/web`.
- Визуальная проверка всех 4 редакторов на 375px в браузере.
- С явного разрешения пользователя — `tester` для обновления 5 `.nuxt.test.ts` файлов и прогона Vitest, затем `code-reviewer`.

## Success Criteria
1. Во всех 4 редакторах секция «Настройки» сразу раскрыта под заданием, без `GroupSelect` и без блока «Ссылка на задание», над ошибками/статусом и единственной кнопкой «Сохранить».
2. Изменение любой настройки НЕ отправляет HTTP-запрос сразу, а выставляет `isDirty = true`.
3. Нажатие «Сохранить» отправляет один `POST`/`PATCH` со всеми изменениями, сбрасывает `isDirty` и показывает плашку «Задание сохранено».
4. Невалидные минуты лимита блокируют сохранение по кнопке «Сохранить» и по Enter, показывают ошибку у `#quiz-time-limit` и переводят фокус в это поле.
5. `lint` и `typecheck` проходят без ошибок.
