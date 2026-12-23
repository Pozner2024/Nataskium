import { expect, test, type Locator, type Page } from '@playwright/test'

async function openScene(page: Page, path: '/' | '/nat') {
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    switch (new URL(route.request().url()).pathname) {
      case '/api/library/groups':
        return route.fulfill({ json: { groups: [] } })
      case '/api/library':
        return route.fulfill({ json: { quizzes: [], page: 1, hasNext: false, nextCursor: null } })
      default:
        return route.abort()
    }
  })
  await page.goto(path)
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
  const explorer = path === '/'
    ? page.locator('.home-hero__nat .nat-explorer')
    : page.locator('.nat-preview-page__card').filter({
      has: page.getByRole('heading', { name: 'Нат-исследователь', exact: true }),
    }).locator('.nat-explorer')
  await expect(explorer).toBeVisible()
  return explorer
}

async function goToEarth(explorer: Locator) {
  const sample = explorer.locator('.nat-explorer__sample')
  // Сцена листает предметы и сама: сколько нажатий останется до Земли, заранее неизвестно
  await expect(async () => {
    await explorer.press('Enter')
    await expect(sample).toHaveAttribute('href', /-earth$/, { timeout: 100 })
  }).toPass({ intervals: [100] })
  return sample
}

test('Земля на главной показывает остров и машущую клешню, затем возвращается', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
  const explorer = await openScene(page, '/')
  const sample = await goToEarth(explorer)
  const claw = explorer.locator('.nat-explorer__wave-claw')

  await expect(claw).toBeVisible()
  const wave = explorer.locator('.nat-explorer__waves')
  await expect(wave).toBeVisible()
  const clip = await wave.evaluate((element) => element.closest('g[clip-path]')?.getAttribute('clip-path'))
  expect(clip).toMatch(/-glass\)$/)
  const motion = await claw.evaluate((element) => getComputedStyle(element).animationName)
  expect(motion).toMatch(/explorer-greeting/)

  await expect(sample).toHaveCount(0)
  await expect(wave).toHaveCount(0)
  await explorer.press('Enter')
  await expect(sample).toHaveAttribute('href', /-flask$/)
})

test('на /nat при сокращении движения остров виден без анимации', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const explorer = await openScene(page, '/nat')
  const sample = await goToEarth(explorer)

  const claw = explorer.locator('.nat-explorer__wave-claw')
  const wave = explorer.locator('.nat-explorer__waves')
  await expect(claw).toBeVisible()
  await expect(wave).toBeVisible()
  expect(await claw.evaluate((element) => getComputedStyle(element).animationName)).toBe('none')
  expect(await wave.evaluate((element) => getComputedStyle(element).animationName)).toBe('none')
  await expect(sample).toHaveCount(0)
  await expect(wave).toHaveCount(0)
})


test('на главной Нат не следит за курсором, в галерее следит', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'Нужен обычный указатель мыши')
  const homeExplorer = await openScene(page, '/')
  const rest = 'rotate(0 255 288)'
  const homeLean = homeExplorer.locator('.nat-figure > g[transform]').first()
  await expect(homeLean).toHaveAttribute('transform', rest)
  for (const x of [30, 1150]) {
    await page.mouse.move(x, 200)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await expect(homeLean).toHaveAttribute('transform', rest)
  }
  await homeExplorer.click()
  await expect(homeExplorer.locator('.nat-explorer__sample')).toHaveAttribute('href', /-(atom|cube)$/)

  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const galleryExplorer = await openScene(page, '/nat')
  await galleryExplorer.scrollIntoViewIfNeeded()
  await expect(galleryExplorer).not.toHaveClass(/nat-robot--paused/)
  await galleryExplorer.hover({ position: { x: 25, y: 80 } })
  await expect(galleryExplorer.locator('.nat-figure > g[transform]').first()).not.toHaveAttribute('transform', rest)
})
