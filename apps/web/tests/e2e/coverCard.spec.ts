import { expect, test, type Page } from '@playwright/test'

// Карточка обложки (ADR 0033): каркас одинаков у всех тем, меняются только цвета
const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const THEMES = [
  'nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry', 'mechanics', 'nature-of-light',
  'cube', 'matrix', 'sands-of-time', 'crystallization', 'universe', 'beyond-the-page', 'butterfly', 'sunny-desk', 'blossom', 'knowledge-engine',
  'chalkboard',
] as const
const TITLE = 'Столицы Европы'
const LONG_TITLE = 'Столицы, крупнейшие города и достопримечательности стран Европы'
const LONG_WORD = 'а'.repeat(40)
// Темы на WebGL без видеокарты открываются дольше обычных 5 секунд
const LOAD_TIMEOUT_MS = 45_000

test.describe.configure({ timeout: 90_000 })

async function openCover(page: Page, introTheme: typeof THEMES[number], title: string, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport)
  await page.route('**/api/play/**', route => route.fulfill({ json: {
    type: 'quiz',
    quiz: {
      title, showAnswers: true, timer: { mode: 'none' }, version: 'v1', introTheme,
      questions: [{
        text: 'Capital of France?', imageUrl: null, selectCount: 1,
        options: ['Paris', 'Rome'].map(text => ({ text, imageUrl: null })),
      }],
    },
  } }))
  await page.goto(`/play/${TOKEN}`)
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
  await expect(page.locator('.intro-player__console')).toBeVisible({ timeout: LOAD_TIMEOUT_MS })
  await page.evaluate(() => document.fonts.ready)
}

async function boxOf(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox()
  if (!box) throw new Error(`Нет на экране: ${selector}`)
  return box
}

async function expectStartVisible(page: Page) {
  await expect(page.locator('.intro-player__start-button')).toBeInViewport({ ratio: 1 })
}

test.describe('Обложка на компьютере', () => {
  test.skip(({ isMobile }) => isMobile, 'Раскладка компьютера')

  for (const theme of THEMES) {
    test(`${theme}: общий каркас, карточка по центру`, async ({ page }) => {
      await openCover(page, theme, TITLE, { width: 1440, height: 900 })
      const card = await boxOf(page, '.intro-player__console')
      const player = await boxOf(page, '.intro-player')
      expect(card.width).toBeCloseTo(760, 0)
      expect(Math.abs(card.x + card.width / 2 - player.x - player.width / 2)).toBeLessThanOrEqual(1)
      await expect(page.locator('.intro-player__console')).toHaveCSS('border-top-width', '2px')
      await expect(page.locator('.intro-player__title')).toHaveCSS('font-size', '48px')
    })

    test(`${theme}: длинное название на невысоком ноутбуке`, async ({ page }) => {
      await openCover(page, theme, LONG_TITLE, { width: 1366, height: 768 })
      await expectStartVisible(page)
    })
  }

  // 48 знаков — ещё не «длинное» название. Высота — то, что остаётся странице в окне браузера на ноутбуке
  for (const viewport of [{ width: 1366, height: 650 }, { width: 1280, height: 600 }]) {
    test(`название в 48 знаков, окно ${viewport.width}×${viewport.height}: «Начать» видна`, async ({ page }) => {
      await openCover(page, 'cube', 'Столицы европейских государств и крупные города.', viewport)
      await expectStartVisible(page)
    })
  }

  test('слово без пробелов не выходит за карточку', async ({ page }) => {
    await openCover(page, 'cube', LONG_WORD, { width: 1440, height: 900 })
    const card = await boxOf(page, '.intro-player__console')
    const title = await boxOf(page, '.intro-player__title')
    expect(title.x + title.width).toBeLessThanOrEqual(card.x + card.width)
    expect(await page.locator('.intro-player__title').evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
  })
})

test.describe('Обложка на телефоне', () => {
  test.skip(({ isMobile }) => !isMobile, 'Раскладка телефона')

  for (const theme of THEMES) {
    test(`${theme}: стоя`, async ({ page }) => {
      await openCover(page, theme, TITLE, { width: 375, height: 812 })
      await expect(page.locator('.intro-player__title')).toHaveCSS('font-size', '26px')
      await expectStartVisible(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    })

    test(`${theme}: на боку карточка не заходит под кнопки`, async ({ page }) => {
      await openCover(page, theme, TITLE, { width: 740, height: 360 })
      await expectStartVisible(page)
      const card = await boxOf(page, '.intro-player__console')
      for (const button of await page.locator('.intro-player__skip, .intro-player__control').all()) {
        const box = await button.boundingBox()
        if (box) expect(box.x).toBeGreaterThanOrEqual(card.x + card.width)
      }
    })
  }
})
