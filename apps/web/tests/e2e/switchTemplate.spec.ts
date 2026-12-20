import { expect, test } from '@playwright/test'
import {
  ACTIVITY_ID,
  COPY_ID,
  CREATED_AT,
  LIBRARY_GROUPS,
  SHARE_TOKEN,
  signInOnReload,
  waitForHydration,
} from './helpers/fillBlanks'

test.describe('Переключение шаблона (SwitchTemplateDialog)', () => {
  test('показывает предупреждения о потерях, конвертирует викторину в «Да/нет» и открывает новый редактор', async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
    await signInOnReload(page)

    let convertBody: Record<string, unknown> | null = null

    await page.route((url) => url.pathname === '/api/folders', (route) => route.fulfill({ json: { folders: [] } }))
    await page.route((url) => url.pathname === '/api/library/groups', (route) => route.fulfill({ json: LIBRARY_GROUPS }))
    await page.route((url) => url.pathname === '/api/quizzes', (route) =>
      route.fulfill({
        json: {
          quizzes: [
            {
              id: ACTIVITY_ID,
              type: 'quiz',
              title: 'Планеты Солнечной системы',
              questionCount: 4,
              gradingScale: 'five',
              shareToken: SHARE_TOKEN,
              joinCode: '2468',
              introTheme: 'nataskium-night',
              folderId: null,
              thumbnail: null,
            },
          ],
        },
      }),
    )
    await page.route((url) => url.pathname === `/api/quizzes/${ACTIVITY_ID}/compatible-templates`, (route) =>
      route.fulfill({
        json: {
          compatibleTemplates: ['truefalse', 'flippairs'],
          details: [
            { type: 'truefalse', keptCount: 3, totalCount: 4 },
            { type: 'flippairs', keptCount: 4, totalCount: 4 },
          ],
        },
      }),
    )
    await page.route((url) => url.pathname === `/api/quizzes/${ACTIVITY_ID}/convert`, async (route) => {
      convertBody = route.request().postDataJSON() as Record<string, unknown>
      await route.fulfill({
        status: 201,
        json: { quizId: COPY_ID, type: 'truefalse' },
      })
    })
    await page.route((url) => url.pathname === `/api/true-false/${COPY_ID}`, (route) =>
      route.fulfill({
        json: {
          trueFalse: {
            id: COPY_ID,
            title: 'Планеты Солнечной системы',
            shareToken: 'GGGGGGGGGGGGGGGGGGGGGG',
            joinCode: '9753',
            showAnswers: true,
            gradingScale: 'five',
            customGradingScale: null,
            group: 'other',
            hiddenFromLibrary: true,
            timer: { mode: 'none' },
            introTheme: 'nataskium-night',
            items: [
              { statement: 'Меркурий ближе всех к Солнцу', answer: true },
              { statement: 'Венера — самая большая планета', answer: false },
            ],
            updatedAt: CREATED_AT,
          },
        },
      }),
    )

    await page.goto('/teacher')
    await waitForHydration(page)

    await page.locator('.activity-menu__trigger').first().click()
    await page.locator('.activity-menu__item').filter({ hasText: /шаблон/i }).click()

    const dialog = page.locator('dialog[open]')
    await expect(dialog).toBeVisible()

    // Предупреждения о частичном переносе (3 из 4) и об отсутствии оценки для flippairs
    const options = dialog.locator('.switch-template-dialog__option')
    await expect(options).toHaveCount(2)
    await expect(options.nth(0).locator('.switch-template-dialog__meta')).toContainText('3')
    await expect(options.nth(0).locator('.switch-template-dialog__meta')).toContainText('4')
    await expect(options.nth(1).locator('.switch-template-dialog__meta')).toContainText(/оценк/i)

    // Конвертация в «Да/нет» -> переход в новый редактор с перенесённым содержимым
    await options.nth(0).click()
    await expect.poll(() => convertBody).toEqual({ targetType: 'truefalse' })
    await expect(page).toHaveURL(new RegExp(`/teacher/true-false/${COPY_ID}`))
    await expect(page.locator('#true-false-title')).toHaveValue('Планеты Солнечной системы')
  })
})
