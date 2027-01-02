import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  ACTIVITY_ID,
  CREATED_AT,
  formatMarkedText,
  LIBRARY_GROUPS,
  mockTeacherApi,
  setEditorContent,
  SHARE_TOKEN,
  signInOnReload,
  SIMPLE_THREE,
  waitForHydration,
} from './helpers/fillBlanks'

type QuizBody = { title: string; questions: { options: object[] }[] }

// На странице всегда есть и панель помощника Ната, поэтому диалог ищем по названию
function leaveDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Есть несохранённые изменения' })
}

test.use({ contextOptions: { reducedMotion: 'reduce' } })

test.describe('Первое сохранение: переход к созданному заданию', () => {
  test('викторина: дописанное во время запроса остаётся, без повторной загрузки и вопроса об уходе', async ({ page }) => {
    await signInOnReload(page)
    const created = Promise.withResolvers<undefined>()
    const bodies: QuizBody[] = []
    const requestsById: string[] = []
    await page.route((url) => url.pathname === '/api/library/groups', (route) => route.fulfill({ json: LIBRARY_GROUPS }))
    await page.route((url) => url.pathname === '/api/quizzes', async (route) => {
      const body = route.request().postDataJSON() as QuizBody
      bodies.push(body)
      await created.promise
      const questions = body.questions.map((question) => ({
        ...question,
        imageUrl: null,
        options: question.options.map((option) => ({ ...option, imageUrl: null })),
      }))
      await route.fulfill({
        status: 201,
        json: { quiz: { ...body, questions, id: ACTIVITY_ID, shareToken: SHARE_TOKEN, joinCode: '5678', createdAt: CREATED_AT, updatedAt: CREATED_AT } },
      })
    })
    await page.route((url) => url.pathname === `/api/quizzes/${ACTIVITY_ID}`, async (route) => {
      requestsById.push(route.request().method())
      await route.abort()
    })

    await page.goto('/teacher/create')
    await waitForHydration(page)
    await page.getByRole('button', { name: /^Викторина/ }).click()
    await expect(page).toHaveURL(/\/teacher\/quiz\/new$/)
    await waitForHydration(page)
    await page.locator('#quiz-title').fill('Океаны')
    const question = page.locator('.question-card__text').first()
    await question.fill('Самый большой океан?')
    const options = page.locator('.question-card__option-text')
    for (const [index, name] of ['Тихий', 'Индийский', 'Атлантический', 'Северный'].entries()) await options.nth(index).fill(name)
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect.poll(() => bodies.length).toBe(1)

    await page.locator('#quiz-title').fill('Океаны Земли')
    await question.fill('Самый большой океан на Земле?')
    created.resolve(undefined)

    await expect(page).toHaveURL(new RegExp(`/teacher/quiz/${ACTIVITY_ID}$`))
    await expect(page.locator('#quiz-title')).toHaveValue('Океаны Земли')
    await expect(question).toHaveValue('Самый большой океан на Земле?')
    await expect(leaveDialog(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Сохранить', exact: true })).toBeEnabled()
    expect(bodies[0]?.title).toBe('Океаны')
    expect(requestsById).toEqual([])

    await page.goBack()
    await expect(leaveDialog(page)).toBeVisible()
  })

  test('«Заполнение пропусков»: поля заблокированы на время запроса, сохранённый текст остаётся', async ({ page }) => {
    await signInOnReload(page)
    const calls = await mockTeacherApi(page)
    const created = Promise.withResolvers<undefined>()
    await page.route((url) => url.pathname === '/api/fill-blanks', async (route) => {
      await created.promise
      await route.fallback()
    })

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)
    await setEditorContent(page, SIMPLE_THREE.title, 'english', SIMPLE_THREE.segments, SIMPLE_THREE.blanks)
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect(page.locator('#fill-blanks-title')).toBeDisabled()
    await expect(page.locator('#fill-blanks-text')).toBeDisabled()
    created.resolve(undefined)

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${ACTIVITY_ID}$`))
    await expect(page.locator('#fill-blanks-text')).toBeEnabled()
    await expect(page.locator('#fill-blanks-title')).toHaveValue(SIMPLE_THREE.title)
    await expect(page.locator('#fill-blanks-text')).toHaveValue(formatMarkedText(SIMPLE_THREE.segments, SIMPLE_THREE.blanks))
    await expect(leaveDialog(page)).toHaveCount(0)
    expect(calls.gets).toEqual([])
    expect(calls.unexpected).toEqual([])
  })
})
