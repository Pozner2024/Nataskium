import { expect, test, type Page } from '@playwright/test'

const LINKS = [
  { place: 'первый экран', name: 'Создать задание бесплатно' },
  { place: 'PreFooter', name: 'Начните сейчас — это бесплатно' },
]

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

test.describe('Кнопки на главной', () => {
  for (const { place, name } of LINKS) {
    test(`${place}: ведёт гостя через вход к созданию задания`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto('/')
      await waitForHydration(page)
      const link = page.getByRole('link', { name })

      await expect(link).toHaveAttribute('href', '/teacher/create')
      await link.click()

      await expect(page).toHaveURL(/\/auth\/login\?next=\/teacher\/create$/)
      expect(errors).toEqual([])
    })
  }
})
