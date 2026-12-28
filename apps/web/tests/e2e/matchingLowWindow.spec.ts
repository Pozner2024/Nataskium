import { expect, test } from '@playwright/test'

// Анимации вылета здесь не проверяются
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const MIN_DEFINITION_WIDTH = 180
// В невысоком окне проигрыватель держит пропорции и становится уже самого окна
const VIEWPORTS = [{ width: 1280, height: 620 }, { width: 1366, height: 650 }, { width: 1440, height: 900 }]

test.skip(({ isMobile }) => isMobile, 'Раскладка компьютера')

for (const viewport of VIEWPORTS) {
  test(`окно ${viewport.width}×${viewport.height}: определению хватает места, поле не шире рамки`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.route('**/api/play/**', route => route.fulfill({ json: {
      type: 'matching',
      matching: {
        title: 'Природа', showAnswers: false, version: 'v1', timer: { mode: 'limit', seconds: 300 }, introTheme: 'nataskium-night',
        terms: ['Фотосинтез', 'Млекопитающее', 'Круговорот воды'],
        definitions: ['Растение получает питание из света', 'Кормит детёнышей молоком', 'Испарение, облака и дождь'],
      },
    } }))
    await page.goto(`/play/${TOKEN}`)
    await page.locator('.intro-player__start-button').click()
    await expect(page.locator('.definition-card').first()).toBeVisible()

    const frame = (await page.locator('.matching-board__card').boundingBox())!
    for (const text of await page.locator('.definition-card__text').all()) {
      const box = (await text.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(MIN_DEFINITION_WIDTH)
      expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width)
    }
  })
}
