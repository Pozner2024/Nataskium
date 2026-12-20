import { expect, test } from '@playwright/test'
import {
  ACTIVITY_ID,
  CREATED_AT,
  LIBRARY_GROUPS,
  SHARE_TOKEN,
  signInOnReload,
  waitForHydration,
} from './helpers/fillBlanks'

const GENERATED_QUIZ = {
  kind: 'quiz' as const,
  title: 'Столицы Европы',
  questions: [
    {
      text: 'Столица Франции?',
      imageId: null,
      options: [
        { text: 'Париж', isCorrect: true, imageId: null },
        { text: 'Лион', isCorrect: false, imageId: null },
      ],
    },
    {
      text: 'Столица Италии?',
      imageId: null,
      options: [
        { text: 'Рим', isCorrect: true, imageId: null },
        { text: 'Милан', isCorrect: false, imageId: null },
      ],
    },
  ],
}

const INLINE_GENERATED_QUIZ = {
  kind: 'quiz' as const,
  title: 'Дополнительные вопросы',
  questions: [
    {
      text: 'Столица Испании?',
      imageId: null,
      options: [
        { text: 'Мадрид', isCorrect: true, imageId: null },
        { text: 'Барселона', isCorrect: false, imageId: null },
      ],
    },
  ],
}

test.describe('AI-генерация заданий', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
    await signInOnReload(page)
    await page.route((url) => url.pathname === '/api/library/groups', (route) => route.fulfill({ json: LIBRARY_GROUPS }))
  })

  test('создаёт черновик на /teacher/ai с hiddenFromLibrary, передаёт его в редактор и сохраняет', async ({ page }) => {
    let generateBody: Record<string, unknown> | null = null
    let createdBody: Record<string, unknown> | null = null

    await page.route((url) => url.pathname === '/api/ai/generate', async (route) => {
      generateBody = route.request().postDataJSON() as Record<string, unknown>
      await route.fulfill({ json: GENERATED_QUIZ })
    })
    await page.route((url) => url.pathname === '/api/quizzes', async (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { quizzes: [] } })
      createdBody = route.request().postDataJSON() as Record<string, unknown>
      await route.fulfill({
        status: 201,
        json: {
          quiz: {
            id: ACTIVITY_ID,
            title: GENERATED_QUIZ.title,
            shareToken: SHARE_TOKEN,
            joinCode: '5678',
            showAnswers: true,
            shuffleQuestions: false,
            gradingScale: null,
            customGradingScale: null,
            group: 'other',
            hiddenFromLibrary: true,
            timer: { mode: 'none' },
            introTheme: 'nataskium-night',
            questions: GENERATED_QUIZ.questions.map((q) => ({
              text: q.text,
              imageId: null,
              imageUrl: null,
              options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect, imageId: null, imageUrl: null })),
            })),
            createdAt: CREATED_AT,
            updatedAt: CREATED_AT,
          },
        },
      })
    })

    await page.goto('/teacher/ai')
    await waitForHydration(page)

    await page.locator('#ai-form-prompt').fill('Столицы Европы для 5 класса')
    await page.getByRole('checkbox', { name: 'Не показывать задание в библиотеке' }).check()
    await page.locator('.ai-activity-form__submit').click()

    await expect(page).toHaveURL(/\/teacher\/quiz\/new/)
    expect(generateBody).toMatchObject({ kind: 'quiz', prompt: 'Столицы Европы для 5 класса' })

    await expect(page.locator('#quiz-title')).toHaveValue('Столицы Европы')
    await expect(page.getByRole('checkbox', { name: 'Не показывать задание в библиотеке' })).toBeChecked()

    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect.poll(() => createdBody).not.toBeNull()
    expect(createdBody).toMatchObject({
      title: 'Столицы Европы',
      hiddenFromLibrary: true,
    })
    await expect(page).toHaveURL(new RegExp(`/teacher/quiz/${ACTIVITY_ID}`))
  })

  test('AiInlineGenerator в редакторе викторины догенерирует вопросы в текущее задание', async ({ page }) => {
    let inlineGenerateBody: Record<string, unknown> | null = null
    await page.route((url) => url.pathname === '/api/ai/generate', async (route) => {
      inlineGenerateBody = route.request().postDataJSON() as Record<string, unknown>
      await route.fulfill({ json: INLINE_GENERATED_QUIZ })
    })

    await page.goto('/teacher/quiz/new')
    await waitForHydration(page)

    // Заполняем первый вопрос, чтобы AI-генератор добавил новый, а не заменил пустой шаблон
    await page.locator('.question-card').first().locator('textarea, input[type="text"]').first().fill('Столица Франции?')
    const beforeCount = await page.locator('.question-card').count()
    await page.locator('.ai-inline-generator__toggle').click()
    await page.locator('#ai-inline-prompt').fill('Ещё вопросы по столицам')
    await page.locator('.ai-inline-generator__submit').click()

    await expect.poll(() => inlineGenerateBody).not.toBeNull()
    expect(inlineGenerateBody).toMatchObject({ kind: 'quiz', prompt: 'Ещё вопросы по столицам' })
    await expect(page.locator('.question-card')).toHaveCount(beforeCount + 1)
    await expect(page.locator('.question-card').first().locator('textarea, input[type="text"]').first()).toHaveValue('Столица Франции?')
    await expect(page.locator('.question-card').last().locator('textarea, input[type="text"]').first()).toHaveValue('Столица Испании?')
  })
})
