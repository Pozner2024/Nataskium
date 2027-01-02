import { expect, test, type Page } from '@playwright/test'

// Анимации вылета здесь не проверяются
test.use({ contextOptions: { reducedMotion: 'reduce' } })
test.skip(({ isMobile }) => !isMobile, 'Раскладка телефона')

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const SMALL_PHONE = { width: 360, height: 640 }
const SMALL_LANDSCAPE = { width: 640, height: 360 }
const COMMON = { title: 'Наука', version: 'v1', timer: { mode: 'none' }, introTheme: 'nataskium-night' }
const LONG_WORD = 'Достопримечательность'
// 60 знаков — предел для карточки
const LONG_TEXT = 'Место, которое заслуживает особого внимания путешественников'
const MIN_DEFINITION_WIDTH = 200

async function openGame(page: Page, viewport: { width: number; height: number }, body: object) {
  await page.setViewportSize(viewport)
  await page.route('**/api/play/**', route => route.fulfill({ json: body }))
  await page.goto(`/play/${TOKEN}`)
  await page.locator('.intro-player__start-button').click()
}

const MATCHING = {
  type: 'matching',
  matching: { ...COMMON, showAnswers: false, terms: [LONG_WORD, 'Вода', 'Кислород'], definitions: [LONG_TEXT, 'Жидкость без цвета и запаха', 'Газ, которым мы дышим'] },
}

test('сопоставление: подсказка с длинным словом не выходит за клетку', async ({ page }) => {
  await openGame(page, SMALL_PHONE, MATCHING)
  await page.locator('.matching-board__pool .term-chip', { hasText: LONG_WORD }).click()
  const drop = page.locator('.definition-card__drop').first()
  await expect(drop).toContainText(LONG_WORD)
  expect(await drop.evaluate((cell) => {
    const range = document.createRange()
    range.selectNodeContents(cell)
    const text = range.getBoundingClientRect()
    const box = cell.getBoundingClientRect()
    return text.left >= box.left && text.right <= box.right && text.top >= box.top && text.bottom <= box.bottom
  })).toBe(true)
})

test('сопоставление на узком экране боком: определение не сжимается в полоску', async ({ page }) => {
  await openGame(page, SMALL_LANDSCAPE, MATCHING)
  const text = await page.locator('.definition-card__text').first().boundingBox()
  expect(text!.width).toBeGreaterThan(MIN_DEFINITION_WIDTH)
})

for (const pairs of [3, 6]) {
  test(`открой пары, пар: ${pairs}: длинный текст виден целиком`, async ({ page }) => {
    const cards = [...Array(pairs * 2).keys()].map(index => ({ pairId: index % pairs, text: index < pairs ? LONG_TEXT : LONG_WORD, imageUrl: null }))
    await openGame(page, SMALL_PHONE, { ...COMMON, type: 'flippairs', cards })
    await page.locator('.flip-pairs-board__card').first().click()
    expect(await page.locator('.flip-pairs-board__text').evaluateAll(texts => texts.every((text) => {
      const face = text.parentElement!
      return text.scrollHeight <= text.clientHeight + 1 && text.clientHeight <= face.clientHeight && text.scrollWidth <= text.clientWidth + 1
    }))).toBe(true)
  })
}

for (const [name, text] of [['короткие слова', 'Кислород'], ['длинный текст', LONG_TEXT]] as const) {
  test(`открой пары, 12 карточек, ${name}: остаются три колонки`, async ({ page }) => {
    const cards = [...Array(12).keys()].map(index => ({ pairId: index % 6, text, imageUrl: null }))
    await openGame(page, SMALL_PHONE, { ...COMMON, type: 'flippairs', cards })
    const tops = await page.locator('.flip-pairs-board__card').evaluateAll(all => all.map(card => (card as HTMLElement).offsetTop))
    expect(tops.filter(top => top === tops[0])).toHaveLength(3)
  })
}

// В теме без рамки карточки стоят ближе всего к краю, где лежит стрелка
test('стрелка «листать вниз» не закрывает точки нижней карточки «Порядка»', async ({ page }) => {
  const items = [...Array(8).keys()].map(index => ({ text: `Событие ${index + 1}`, imageUrl: null }))
  await openGame(page, SMALL_PHONE, { ...COMMON, introTheme: 'matrix', type: 'rankorder', showAnswers: false, isGraded: false, prompt: 'По возрастанию', startLabel: '', endLabel: '', items })
  const handle = page.locator('.rank-order-board__handle').nth(5)
  await expect(handle).toBeVisible()
  const arrow = page.locator('.intro-player__more-button')
  await expect(arrow).toBeVisible()
  const arrowBox = (await arrow.boundingBox())!
  // Точки — на одной высоте со стрелкой, ниже ещё есть что листать
  await handle.evaluate((grip, arrowMiddle) => {
    const { top, height } = grip.getBoundingClientRect()
    grip.closest('.intro-player__content')!.scrollTop += top + height / 2 - arrowMiddle
  }, arrowBox.y + arrowBox.height / 2)
  await expect(arrow).toBeVisible()
  const hit = await handle.evaluate((grip) => {
    const { left, top, width, height } = grip.querySelector('svg')!.getBoundingClientRect()
    return { y: top + height / 2, isGrip: grip.contains(document.elementFromPoint(left + width / 2, top + height / 2)) }
  })
  expect(hit.y).toBeGreaterThan(arrowBox.y)
  expect(hit.y).toBeLessThan(arrowBox.y + arrowBox.height)
  expect(hit.isGrip).toBe(true)
})

test('стрелка «листать вниз» не лежит на середине нижней кнопки', async ({ page }) => {
  const items = ['Один', 'Два', 'Три', 'Четыре', 'Пять', 'Шесть'].map(text => ({ text, imageUrl: null }))
  await openGame(page, SMALL_PHONE, { ...COMMON, type: 'rankorder', showAnswers: false, isGraded: false, prompt: 'По возрастанию', startLabel: '', endLabel: '', items })
  const check = page.locator('.rank-order-board__check')
  await expect(check).toBeVisible()
  // Кнопка прижата к нижнему краю, под ней ещё есть что листать
  await check.evaluate((button) => {
    const slot = button.closest('.intro-player__content')!
    slot.scrollTop += button.getBoundingClientRect().bottom - slot.getBoundingClientRect().bottom
  })
  await expect(page.locator('.intro-player__more-button')).toBeVisible()
  expect(await check.evaluate((button) => {
    const { left, top, width, height } = button.getBoundingClientRect()
    return button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  })).toBe(true)
})
