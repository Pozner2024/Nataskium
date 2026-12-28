import { expect, test } from '@playwright/test'

// Анимации вылета здесь не проверяются
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const MAX_GAP_DIFFERENCE = 24
const DESKTOPS = [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]
// Ниже кроссворд занимает почти всю высоту окна, свободного места для выравнивания нет
const CROSSWORD_MIN_HEIGHT = 900
const COMMON = { title: 'Столицы', version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night' }
const GAMES = [
  {
    name: 'Открой пары',
    first: '.flip-pairs-board__grid',
    last: '.flip-pairs-board__grid',
    body: {
      ...COMMON, type: 'flippairs',
      cards: [0, 1, 2, 3, 0, 1, 2, 3].map(pairId => ({ pairId, text: `Город ${pairId}`, imageUrl: null })),
    },
  },
  {
    name: 'Кроссворд',
    first: '.crossword-board__progress',
    last: '.crossword-board__finish',
    body: {
      ...COMMON, type: 'crossword', showAnswers: false, width: 4, height: 3,
      words: [
        { number: 1, direction: 'across', row: 0, col: 0, length: 4, clue: 'Домашнее животное' },
        { number: 1, direction: 'down', row: 0, col: 0, length: 3, clue: 'Морское млекопитающее' },
        { number: 2, direction: 'down', row: 0, col: 2, length: 3, clue: 'Столица Италии' },
      ],
    },
  },
]

test.skip(({ isMobile }) => isMobile, 'Раскладка компьютера')

for (const viewport of DESKTOPS) {
  for (const { name, first, last, body } of GAMES) {
    test(`${name}, ${viewport.width}×${viewport.height}: сверху и снизу одинаково места`, async ({ page }) => {
      test.skip(body.type === 'crossword' && viewport.height < CROSSWORD_MIN_HEIGHT, 'Нет свободного места')
      await page.setViewportSize(viewport)
      await page.route('**/api/play/**', route => route.fulfill({ json: body }))
      await page.goto(`/play/${TOKEN}`)
      await page.locator('.intro-player__start-button').click()
      await expect(page.locator(last)).toBeVisible()

      const slot = (await page.locator('.intro-player__content').boundingBox())!
      const top = (await page.locator(first).boundingBox())!
      const bottom = (await page.locator(last).boundingBox())!
      const above = top.y - slot.y
      const below = slot.y + slot.height - bottom.y - bottom.height
      expect(Math.abs(above - below)).toBeLessThanOrEqual(MAX_GAP_DIFFERENCE)
    })
  }
}
