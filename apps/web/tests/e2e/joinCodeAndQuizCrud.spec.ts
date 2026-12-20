import { expect, test } from '@playwright/test'
import {
  ACTIVITY_ID,
  assertZeroHorizontalOverflow,
  CREATED_AT,
  LIBRARY_GROUPS,
  SHARE_TOKEN,
  signInOnReload,
  startIntro,
  waitForHydration,
} from './helpers/fillBlanks'

const JOIN_CODE = '5678'
const UPDATED_AT = '2026-12-20T12:00:00.000Z'

test.describe('CRUD викторины и вход по коду (375px / desktop)', () => {
  test('создаёт и редактирует викторину со шкалой, затем открывает её по короткому коду из шапки', async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
    await signInOnReload(page)

    let createdBody: Record<string, unknown> | null = null
    let patchedBody: Record<string, unknown> | null = null
    let patchedIfMatch: string | undefined
    let resolvedCode: string | null = null

    let currentTitle = 'Океаны Земли'
    let currentUpdatedAt = CREATED_AT

    const buildQuizResponse = () => ({
      quiz: {
        id: ACTIVITY_ID,
        title: currentTitle,
        shareToken: SHARE_TOKEN,
        joinCode: JOIN_CODE,
        showAnswers: true,
        shuffleQuestions: false,
        gradingScale: 'ten',
        customGradingScale: null,
        group: 'geography',
        timer: { mode: 'none' },
        introTheme: 'nataskium-night',
        questions: [
          {
            text: 'Самый большой океан?',
            imageId: null,
            imageUrl: null,
            options: [
              { text: 'Тихий', isCorrect: true, imageId: null, imageUrl: null },
              { text: 'Индийский', isCorrect: false, imageId: null, imageUrl: null },
            ],
          },
        ],
        createdAt: CREATED_AT,
        updatedAt: currentUpdatedAt,
      },
    })

    await page.route((url) => url.pathname === '/api/library/groups', (route) => route.fulfill({ json: LIBRARY_GROUPS }))
    await page.route((url) => url.pathname === '/api/quizzes', async (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { quizzes: [] } })
      createdBody = route.request().postDataJSON() as Record<string, unknown>
      currentTitle = String(createdBody.title ?? currentTitle)
      await route.fulfill({ status: 201, json: buildQuizResponse() })
    })
    await page.route((url) => url.pathname === `/api/quizzes/${ACTIVITY_ID}`, async (route) => {
      if (route.request().method() === 'PATCH') {
        patchedIfMatch = route.request().headers()['if-match']
        patchedBody = route.request().postDataJSON() as Record<string, unknown>
        currentTitle = String(patchedBody.title ?? currentTitle)
        currentUpdatedAt = UPDATED_AT
      }
      await route.fulfill({ json: buildQuizResponse() })
    })
    await page.route((url) => url.pathname === '/api/play/resolve-code', async (route) => {
      const body = route.request().postDataJSON() as { code: string }
      resolvedCode = body.code
      await route.fulfill({ json: { shareToken: SHARE_TOKEN } })
    })
    await page.route((url) => url.pathname === `/api/play/${SHARE_TOKEN}`, (route) =>
      route.fulfill({
        json: {
          type: 'quiz',
          quiz: {
            title: currentTitle,
            showAnswers: true,
            timer: { mode: 'none' },
            version: 'v1',
            introTheme: 'nataskium-night',
            questions: [
              {
                text: 'Самый большой океан?',
                imageUrl: null,
                selectCount: 1,
                options: [
                  { text: 'Тихий', imageUrl: null },
                  { text: 'Индийский', imageUrl: null },
                ],
              },
            ],
          },
        },
      }),
    )

    // 1. Создание викторины со шкалой оценивания
    await page.goto('/teacher/quiz/new')
    await waitForHydration(page)

    await page.locator('#quiz-title').fill('Океаны Земли')
    const card = page.locator('.question-card').first()
    await card.locator('textarea, input[type="text"]').first().fill('Самый большой океан?')
    const optionInputs = card.locator('ul input[type="text"]')
    await optionInputs.nth(0).fill('Тихий')
    await optionInputs.nth(1).fill('Индийский')
    await optionInputs.nth(2).fill('Атлантический')
    await optionInputs.nth(3).fill('Северный Ледовитый')

    await page.getByRole('switch', { name: 'Ставить оценку' }).click()
    await page.getByRole('radio', { name: '10 баллов' }).check()
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()

    await expect.poll(() => createdBody).not.toBeNull()
    expect(createdBody).toMatchObject({ title: 'Океаны Земли', gradingScale: 'ten' })
    await expect(page).toHaveURL(new RegExp(`/teacher/quiz/${ACTIVITY_ID}`))

    // 2. Редактирование сохранённой викторины (PATCH с If-Match)
    await page.locator('#quiz-title').fill('Океаны и моря Земли')
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()

    await expect.poll(() => patchedBody).not.toBeNull()
    expect(patchedBody).toMatchObject({ title: 'Океаны и моря Земли' })
    expect(patchedIfMatch).toBe(`"${ACTIVITY_ID}:${CREATED_AT}"`)
    await expect(page.locator('.quiz-editor__saved')).toBeVisible()

    // 3. Вход по коду в шапке (на 375px / desktop) -> переход на /play/:token
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await waitForHydration(page)

    const visibleBar = page.locator('.join-code-bar').filter({ has: page.locator('input:visible') }).first()
    await visibleBar.locator('.join-code-bar__input').fill(JOIN_CODE)
    await visibleBar.locator('.join-code-bar__submit').click()

    await expect.poll(() => resolvedCode).toBe(JOIN_CODE)
    await expect(page).toHaveURL(new RegExp(`/play/${SHARE_TOKEN}`))

    await startIntro(page)
    await expect(page.getByText('Самый большой океан?')).toBeVisible()
    await assertZeroHorizontalOverflow(page)
  })
})
