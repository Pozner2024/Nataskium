import { expect, test } from '@playwright/test'
import {
  ACTIVITY_ID,
  CREATED_AT,
  SHARE_TOKEN,
  SIMPLE_THREE,
  buildTeacherPayload,
  mockTeacherApi,
  readCopiedText,
  setEditorContent,
  signInOnReload,
  spyClipboard,
  waitForHydration,
} from './helpers/fillBlanks'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

test.describe('F1 редактор учителя: Fill in the blanks — Tier 1', () => {
  test('T1-F1-01: переход с /teacher/create на редактор «Заполнение пропусков»', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/create')
    await waitForHydration(page)

    const typeButton = page.getByRole('button', { name: /Заполнение пропусков|Fill in the blanks/i })
    await expect(typeButton).toBeVisible()
    await typeButton.click()

    await expect(page).toHaveURL(/\/teacher\/fill-blanks\/new$/)
    await expect(page.locator('form input[type="text"]').first()).toBeVisible()
    await expect(page.locator('#quiz-group')).toBeVisible()
    await expect(page.locator('form textarea').first()).toBeVisible()
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F1-02: создание нового задания с 3 пропусками, сохранение, ссылка и кнопка «Пройти задание»', async ({ page }) => {
    await signInOnReload(page)
    await spyClipboard(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    await setEditorContent(page, SIMPLE_THREE.title, 'english', SIMPLE_THREE.segments, SIMPLE_THREE.blanks)
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${ACTIVITY_ID}$`))
    expect(calls.creates).toHaveLength(1)
    const created = calls.creates[0]
    expect(created).toMatchObject({
      title: SIMPLE_THREE.title,
      group: 'english',
      segments: SIMPLE_THREE.segments,
      blanks: SIMPLE_THREE.blanks,
    })

    const savedStatus = page.locator('[role="status"]').filter({ hasText: /Задание сохранено|Activity saved/i })
    await expect(savedStatus).toBeVisible()
    await savedStatus.getByRole('button', { name: /Скопировать ссылку|Copy link/i }).click()
    expect(await readCopiedText(page)).toContain(`/play/${SHARE_TOKEN}`)
    await expect(savedStatus.getByRole('link', { name: /Пройти задание|Try it/i })).toHaveAttribute('href', `/play/${SHARE_TOKEN}`)
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F1-03: загрузка существующего задания, добавление 4-го пропуска и PATCH', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto(`/teacher/fill-blanks/${ACTIVITY_ID}`)
    await waitForHydration(page)

    await expect(page.locator('form input[type="text"]').first()).toHaveValue(SIMPLE_THREE.title)
    expect(calls.gets).toEqual([ACTIVITY_ID])

    const updatedSegments = [...SIMPLE_THREE.segments.slice(0, 3), ' and ', ' home.']
    const updatedBlanks = [...SIMPLE_THREE.blanks, 'return']
    await setEditorContent(page, 'Morning Routine Updated', 'english', updatedSegments, updatedBlanks)
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect.poll(() => calls.patches.length).toBe(1)
    expect(calls.patches[0]).toEqual({
      id: ACTIVITY_ID,
      ifMatch: `"${ACTIVITY_ID}:${CREATED_AT}"`,
      body: expect.objectContaining({
        title: 'Morning Routine Updated',
        segments: updatedSegments,
        blanks: updatedBlanks,
      }),
    })
    await expect(page.locator('[role="status"]').filter({ hasText: /Задание сохранено|Activity saved/i })).toBeVisible()
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F1-04: экран настроек — автосохранение showAnswers, шкалы 5 баллов, лимита 5 мин и светлой темы', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page, {
      activity: buildTeacherPayload({
        showAnswers: false,
        gradingScale: null,
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
      }),
    })

    await page.goto(`/teacher/fill-blanks/${ACTIVITY_ID}`)
    await waitForHydration(page)

    await page.getByRole('button', { name: /Сохранить и открыть настройки/i }).click()
    await expect(page.locator('#quiz-show-answers')).toBeVisible()

    await page.locator('#quiz-show-answers').click()
    await expect.poll(() => calls.patches.some((p) => p.body.showAnswers === true)).toBe(true)

    await page.locator('#quiz-grading').click()
    await page.locator('input[name="quiz-scale"][value="five"]').check()
    await expect.poll(() => calls.patches.some((p) => p.body.gradingScale === 'five')).toBe(true)

    await page.locator('input[name="quiz-timer"][value="limit"]').check()
    const limitInput = page.locator('#quiz-time-limit')
    await limitInput.fill('5')
    await limitInput.dispatchEvent('change')
    await expect
      .poll(() =>
        calls.patches.some((p) => {
          const timer = p.body.timer as { mode?: string; seconds?: number } | undefined
          return timer?.mode === 'limit' && timer.seconds === 300
        }),
      )
      .toBe(true)

    await page
      .locator('label', { has: page.locator('input[name="quiz-style"][value="nataskium-day"]') })
      .click()
    await expect.poll(() => calls.patches.some((p) => p.body.introTheme === 'nataskium-day')).toBe(true)

    await expect(page.getByText(/Сохранено ✓|Saved ✓/i)).toBeVisible()
    await expect(page.getByRole('link', { name: /Посмотреть глазами ученика|View as a student/i })).toHaveAttribute(
      'href',
      `/play/${SHARE_TOKEN}`,
    )
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F1-05: карточка «Заполнение пропусков» в «Мои задания» и копирование ссылки', async ({ page }) => {
    await signInOnReload(page)
    await spyClipboard(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher')
    await waitForHydration(page)

    const card = page.getByRole('article', { name: SIMPLE_THREE.title })
    await expect(card).toBeVisible()
    await expect(card).toContainText(/Заполнение пропусков|Fill in the blanks/i)
    await expect(card).toContainText(/3/)
    await expect(card).toContainText(/5 баллов|5-point/i)

    await card.getByRole('button', { name: new RegExp(`Скопировать ссылку.*${SIMPLE_THREE.title}`, 'i') }).click()
    expect(await readCopiedText(page)).toContain(`/play/${SHARE_TOKEN}`)
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F1-06: удаление задания из «Мои задания» через AppConfirmDialog', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher')
    await waitForHydration(page)

    const card = page.getByRole('article', { name: SIMPLE_THREE.title })
    await expect(card).toBeVisible()

    await card.locator('.activity-menu__trigger').click()
    await card.getByRole('button', { name: /Удалить|Delete/i }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /Удалить|Delete/i }).click()

    await expect.poll(() => calls.deletes).toEqual([ACTIVITY_ID])
    await expect(page.getByRole('article', { name: SIMPLE_THREE.title })).toHaveCount(0)
    expect(calls.unexpected).toEqual([])
  })
})

test.describe('F1 редактор учителя: границы и валидация — Tier 2', () => {
  test('T2-F1-01: минимальная граница — ровно 2 пропуска успешно сохраняются', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    await setEditorContent(page, 'Two Blanks', 'english', ['The ', ' sleeps on the ', '.'], ['cat', 'sofa'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${ACTIVITY_ID}$`))
    expect(calls.creates).toHaveLength(1)
    expect(calls.creates[0]?.blanks).toEqual(['cat', 'sofa'])
    expect(calls.unexpected).toEqual([])
  })

  test('T2-F1-02: меньше минимума пропусков (0 и 1 пропуск) блокируется клиентской валидацией', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    await setEditorContent(page, 'Too Few', 'english', ['No blanks here at all.'], [])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    await expect(page.locator('[aria-invalid="true"]').first()).toBeFocused()
    expect(calls.creates).toHaveLength(0)

    await setEditorContent(page, 'One Blank', 'english', ['Only ', ' blank.'], ['one'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    expect(calls.creates).toHaveLength(0)
    expect(calls.unexpected).toEqual([])
  })

  test('T2-F1-03: дублирующиеся слова пропусков (с учётом регистра и пробелов) отклоняются', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    await setEditorContent(page, 'Duplicates', 'english', ['First ', ' and second ', '.'], ['Hang  out', 'hang out'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    expect(calls.creates).toHaveLength(0)
    expect(calls.unexpected).toEqual([])
  })

  test('T2-F1-04: пустой пропуск и слово длиннее 60 символов отклоняются без отправки API', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    await setEditorContent(page, 'Empty Blank', 'english', ['First ', ' and second ', '.'], ['', 'valid'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    expect(calls.creates).toHaveLength(0)

    const tooLongWord = 'w'.repeat(61)
    await setEditorContent(page, 'Long Blank', 'english', ['First ', ' and second ', '.'], [tooLongWord, 'valid'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    expect(calls.creates).toHaveLength(0)
    expect(calls.unexpected).toEqual([])
  })

  test('T2-F1-05: максимум 20 пропусков допустим, 21 пропуск и текст > 3000 символов отклоняются', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    const twentyBlanks = Array.from({ length: 20 }, (_, i) => `word${i + 1}`)
    const twentyOneSegments = Array.from({ length: 21 }, (_, i) => (i === 0 ? 'Start ' : ' mid '))
    await setEditorContent(page, 'Twenty Blanks', 'english', twentyOneSegments, twentyBlanks)
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${ACTIVITY_ID}$`))
    expect(calls.creates).toHaveLength(1)
    expect(calls.creates[0]?.blanks).toHaveLength(20)

    const twentyOneBlanks = Array.from({ length: 21 }, (_, i) => `word${i + 1}`)
    const twentyTwoSegments = Array.from({ length: 22 }, () => ' a ')
    await setEditorContent(page, 'Twenty One Blanks', 'english', twentyTwoSegments, twentyOneBlanks)
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    expect(calls.patches).toHaveLength(0)

    const longBody = 'x'.repeat(3005)
    await setEditorContent(page, 'Too Long Text', 'english', [longBody, ' ', ''], ['alpha', 'beta'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.locator('[role="alert"]').first()).toBeVisible()
    expect(calls.patches).toHaveLength(0)
    expect(calls.unexpected).toEqual([])
  })

  test('T2-F1-06: HTTP-ошибки редактора (404, 409 лимит 100 заданий) и защита от XSS в полях', async ({ page }) => {
    await signInOnReload(page)
    await mockTeacherApi(page, { getStatus: 404 })

    await page.goto(`/teacher/fill-blanks/${ACTIVITY_ID}`)
    await waitForHydration(page)
    await expect(page.getByRole('alert')).toContainText(/не найдено|not found/i)
    await expect(page.getByRole('link', { name: /К моим заданиям|Back to my activities/i })).toHaveAttribute('href', '/teacher')

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const callsLimit = await mockTeacherApi(page, { createStatus: 409 })
    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)

    const xssTitle = '<script>window.__xss=1</script>Title'
    await setEditorContent(page, xssTitle, 'english', ['Safe <img src=x onerror="window.__xss=2"> ', ' end ', '.'], ['one', 'two'])
    await page.getByRole('button', { name: /^Сохранить$/i }).click()

    await expect(page.getByRole('alert')).toContainText(/100/)
    expect(callsLimit.creates).toHaveLength(1)
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
    expect(callsLimit.unexpected).toEqual([])
  })
})

test.describe('Tier 3 редактор: комбинация защиты от ухода и статуса сохранения', () => {
  test('T3-08: правка сбрасывает плашку «Сохранено», AppConfirmDialog удерживает и отпускает с изменениями', async ({ page }) => {
    await signInOnReload(page)
    await mockTeacherApi(page)

    await page.goto(`/teacher/fill-blanks/${ACTIVITY_ID}`)
    await waitForHydration(page)

    await page.getByRole('button', { name: /^Сохранить$/i }).click()
    const savedNotice = page.locator('[role="status"]').filter({ hasText: /Задание сохранено|Activity saved/i })
    await expect(savedNotice).toBeVisible()

    const titleInput = page.locator('form input[type="text"]').first()
    await titleInput.fill(`${SIMPLE_THREE.title}!`)

    await expect(savedNotice).toHaveCount(0)
    await expect(page.locator('form').getByText(/Есть несохранённые изменения|You have unsaved changes/i)).toBeVisible()

    await page.getByRole('link', { name: /^Задания$|^Activities$/i }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: /Остаться|Stay/i }).click()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${ACTIVITY_ID}$`))
    await expect(titleInput).toHaveValue(`${SIMPLE_THREE.title}!`)

    await page.getByRole('link', { name: /^Задания$|^Activities$/i }).click()
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /Уйти без сохранения|Leave without saving/i }).click()
    await expect(page).toHaveURL(/\/teacher$/)
  })
})
