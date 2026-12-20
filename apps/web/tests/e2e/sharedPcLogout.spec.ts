import { expect, test, type Page } from '@playwright/test'
import {
  LIBRARY_GROUPS,
  SIGNED_IN_HINT_KEY,
  TEACHER_SESSION,
  waitForHydration,
} from './helpers/fillBlanks'

const MOBILE_VIEWPORT = { width: 375, height: 812 }

async function triggerLogoutButton(page: Page): Promise<void> {
  const barLogout = page.locator('.app-header__bar-logout')
  if (await barLogout.isVisible()) {
    await barLogout.click()
    return
  }
  const menuLogout = page.locator('.app-header__logout')
  if (!(await menuLogout.isVisible())) {
    await page.locator('.app-header__burger').click()
    await expect(menuLogout).toBeVisible()
  }
  await menuLogout.click()
}

test.describe('Выход на общем ПК', () => {
  test('выход из редактора предупреждает о несохранённых правках, отмена сохраняет черновик, подтверждение очищает сессию', async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === 'phone') await page.setViewportSize(MOBILE_VIEWPORT)

    let signedIn = true
    let logoutCalls = 0

    await page.addInitScript((key) => {
      if (window.top === window) localStorage.setItem(key, '1')
    }, SIGNED_IN_HINT_KEY)
    await page.route((url) => url.pathname === '/api/auth/refresh', (route) =>
      signedIn ? route.fulfill({ json: TEACHER_SESSION }) : route.fulfill({ status: 401, json: { error: 'Unauthorized' } }),
    )
    await page.route((url) => url.pathname === '/api/auth/logout', (route) => {
      logoutCalls += 1
      signedIn = false
      return route.fulfill({ status: 204, body: '' })
    })
    await page.route((url) => url.pathname === '/api/library/groups', (route) => route.fulfill({ json: LIBRARY_GROUPS }))

    await page.goto('/teacher/quiz/new')
    await waitForHydration(page)

    const titleInput = page.locator('#quiz-title')
    await titleInput.fill('Контрольная 7А — черновик')

    // Первая попытка выхода открывает диалог предупреждения; отмена оставляет черновик на месте
    await triggerLogoutButton(page)
    const dialog = page.locator('dialog[open]')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Остаться' }).click()
    await expect(dialog).toHaveCount(0)
    expect(logoutCalls).toBe(0)
    await expect(titleInput).toHaveValue('Контрольная 7А — черновик')

    // Подтверждение выхода вызывает /api/auth/logout, чистит признак входа и уводит из кабинета
    await triggerLogoutButton(page)
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Выйти' }).click()

    await expect.poll(() => logoutCalls).toBe(1)
    await expect(page).not.toHaveURL(/\/teacher($|\/)/)
    const hint = await page.evaluate((key) => localStorage.getItem(key), SIGNED_IN_HINT_KEY)
    expect(hint).toBeNull()
  })

  test('выход в одной вкладке синхронно разлогинивает вторую вкладку кабинета', async ({ context }, testInfo) => {
    const page1 = await context.newPage()
    const page2 = await context.newPage()
    if (testInfo.project.name === 'phone') {
      await page1.setViewportSize(MOBILE_VIEWPORT)
      await page2.setViewportSize(MOBILE_VIEWPORT)
    }

    let signedIn = true
    await context.addInitScript((key) => {
      if (window.top === window) localStorage.setItem(key, '1')
    }, SIGNED_IN_HINT_KEY)
    await context.route((url) => url.pathname === '/api/auth/refresh', (route) =>
      signedIn ? route.fulfill({ json: TEACHER_SESSION }) : route.fulfill({ status: 401, json: { error: 'Unauthorized' } }),
    )
    await context.route((url) => url.pathname === '/api/auth/logout', (route) => {
      signedIn = false
      return route.fulfill({ status: 204, body: '' })
    })
    await context.route((url) => url.pathname === '/api/quizzes', (route) => route.fulfill({ json: { quizzes: [] } }))
    await context.route((url) => url.pathname === '/api/folders', (route) => route.fulfill({ json: { folders: [] } }))

    await page1.goto('/teacher')
    await waitForHydration(page1)
    await page2.goto('/teacher')
    await waitForHydration(page2)

    await expect(page2).toHaveURL(/\/teacher$/)

    await triggerLogoutButton(page1)

    await expect(page1).not.toHaveURL(/\/teacher($|\/)/)
    await expect(page2).not.toHaveURL(/\/teacher($|\/)/)

    await page1.close()
    await page2.close()
  })
})
