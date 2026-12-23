import type { Page, TestInfo } from '@playwright/test'

// С 1200px вместо бургера в шапке обычное меню: проверки шторки с мышью идут на ширине планшета
const BURGER_VIEWPORT = { width: 1024, height: 800 }

export async function useBurgerViewport(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === 'desktop') await page.setViewportSize(BURGER_VIEWPORT)
}
