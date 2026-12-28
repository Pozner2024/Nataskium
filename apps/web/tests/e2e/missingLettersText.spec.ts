import { expect, test, type Page } from '@playwright/test'

// Анимации вылета здесь не проверяются
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const GAPS = 14
// Четыре длинных варианта встают в два ряда: закреплённая панель выше всего
const CHOICES = ['оро', 'оло', 'ере', 'еле']
const LANDSCAPE_PHONE = { width: 667, height: 375 }
const LINE = 'рова пасётся на лугу и даёт ребятам вкусное свежее молоко. Летом к'

async function openText(page: Page) {
  await page.route('**/api/play/**', route => route.fulfill({ json: {
    type: 'missingletters', title: 'Гласные', showAnswers: false, version: 'v1', timer: { mode: 'none' },
    introTheme: 'nataskium-night', shuffleQuestions: false, answerMode: 'choices',
    content: {
      format: 'text',
      segments: ['Летом к', ...Array.from({ length: GAPS - 1 }, () => LINE), 'рова.'],
      choices: Array.from({ length: GAPS }, () => CHOICES),
    },
  } }))
  await page.goto(`/play/${TOKEN}`)
  await page.locator('.intro-player__start-button').click()
  await expect(page.locator('.text-play-stage__choice').first()).toBeVisible()
}

// Пропуск виден сам, а не лежит под закреплёнными вариантами
async function expectActiveGapVisible(page: Page) {
  await expect(page.locator('.text-play-stage__dock')).toBeInViewport({ ratio: 1 })
  await expect.poll(() => page.locator('.text-play-stage__slot--active').evaluate((slot) => {
    const { left, top, width, height } = slot.getBoundingClientRect()
    return [top + 1, top + height - 1].every(y => slot.contains(document.elementFromPoint(left + width / 2, y)))
  })).toBe(true)
}

test('варианты стоят над текстом', async ({ page }) => {
  await openText(page)
  const dock = await page.locator('.text-play-stage__dock').boundingBox()
  const text = await page.locator('.text-play-stage__passage').boundingBox()
  expect(dock!.y + dock!.height).toBeLessThanOrEqual(text!.y)
})

for (const landscape of [false, true]) {
  test(`${landscape ? 'телефон на боку: ' : ''}активный пропуск виден при движении вперёд и назад`, async ({ page, isMobile }) => {
    test.skip(landscape && !isMobile, 'Раскладка телефона')
    if (landscape) await page.setViewportSize(LANDSCAPE_PHONE)
    await openText(page)
    for (let gap = 1; gap < GAPS; gap += 1) {
      await page.locator('.text-play-stage__choice').nth(1).click()
      await expectActiveGapVisible(page)
    }
    for (let gap = 1; gap < GAPS; gap += 1) {
      await page.locator('.text-play-stage__nav').first().click()
      await expectActiveGapVisible(page)
    }
  })
}
