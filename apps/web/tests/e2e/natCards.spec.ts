import { expect, test, type Page } from '@playwright/test'

const CARDS_COUNT = 6

function sceneCard(page: Page) {
  return page.locator('.nat-preview-page__card').filter({
    has: page.getByRole('heading', { name: 'Собирает задание', exact: true }),
  })
}

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

async function scrollToBottom(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
}

test.describe('NatCards при prefers-reduced-motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('свежая загрузка сверху показывает все карточки', async ({ page }) => {
    await page.goto('/nat')
    await waitForHydration(page)

    await expect(sceneCard(page).getByTestId('nat-card')).toHaveCount(CARDS_COUNT)
  })

  test('перезагрузка внизу страницы и прокрутка вверх показывают все карточки', async ({ page }) => {
    await page.goto('/nat')
    await waitForHydration(page)
    await scrollToBottom(page)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

    await page.reload()
    await waitForHydration(page)
    // Без этого проверка ничего не значит: сцена должна смонтироваться за экраном
    await expect(sceneCard(page)).not.toBeInViewport()

    await sceneCard(page).scrollIntoViewIfNeeded()

    await expect(sceneCard(page).getByTestId('nat-card')).toHaveCount(CARDS_COUNT)
  })
})
