import { expect, test, type Page } from '@playwright/test'

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const TIMEOUT = 45_000
const THEMES = ['cube', 'matrix', 'universe', 'sands-of-time', 'crystallization', 'beyond-the-page', 'knowledge-engine', 'chalkboard'] as const
const LIMIT = 60

async function openGame(page: Page, theme: typeof THEMES[number]) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/play/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/check')) return route.fulfill({ json: { correct: [0] } })
    if (path.endsWith('/finish')) return route.fulfill({ json: { result: { percent: 100, grade: '5', correctCount: 2, partialCount: 0, totalCount: 2 } } })
    return route.fulfill({ json: {
      type: 'quiz',
      quiz: {
        title: 'Capitals', showAnswers: true, timer: { mode: 'limit', seconds: LIMIT }, version: 'v1', introTheme: theme,
        questions: ['Capital of France?', 'Capital of Italy?'].map((text, index) => ({
          text, imageUrl: null, selectCount: 1,
          options: (index === 0 ? ['Paris', 'Rome'] : ['Rome', 'Paris']).map(option => ({ text: option, imageUrl: null })),
        })),
      },
    } })
  })
  await page.goto(`/play/${TOKEN}`)
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
  if (theme === 'knowledge-engine') await expect(page.locator('.knowledge-engine-scene')).toBeAttached({ timeout: TIMEOUT })
  if (theme === 'chalkboard') await expect(page.locator('.chalkboard-scene')).toBeAttached({ timeout: TIMEOUT })
  return errors
}

async function expectPlayable(page: Page, theme: typeof THEMES[number]) {
  await expect(page.locator('.play-question__text')).toHaveText('Capital of France?', { timeout: TIMEOUT })
  await expect(page.locator(`.${theme}-scene__canvas`)).toHaveCount(0, { timeout: TIMEOUT })
  if (theme === 'beyond-the-page') await expect(page.locator('.beyond-the-page-scene__film')).toHaveCount(0)
  await expect(page.locator('.entrance-card--entering')).toHaveCount(0, { timeout: TIMEOUT })
  const [minutes = 0, seconds = 0] = (await page.locator('.play-timer__time').innerText()).split(':').map(Number)
  expect(minutes * 60 + seconds).toBeGreaterThanOrEqual(55)
  await page.getByRole('button', { name: 'Paris', exact: true }).click()
  await expect(page.locator('.play-question__text')).toHaveText('Capital of Italy?')
  await page.getByRole('button', { name: 'Rome', exact: true }).click()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await expect(page.locator(`.${theme}-scene__canvas`)).toHaveCount(0)
}

for (const theme of THEMES) {
  test(`${theme}: интро, таймер, два вопроса и результат`, async ({ page }) => {
    test.setTimeout(90_000)
    const errors = await openGame(page, theme)
    await page.locator('.intro-player__start-button').click()
    if (theme === 'sands-of-time') await expect(page.locator('.sands-of-time-scene__cover--away')).toBeAttached({ timeout: TIMEOUT })
    await expectPlayable(page, theme)
    expect(errors).toEqual([])
  })

  test(`${theme}: пропуск не блокирует игру`, async ({ page }) => {
    test.setTimeout(90_000)
    const errors = await openGame(page, theme)
    await page.locator('.intro-player__skip').click()
    await expectPlayable(page, theme)
    expect(errors).toEqual([])
  })

  test(`${theme}: reduced motion не запускает WebGL`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors = await openGame(page, theme)
    await page.locator('.intro-player__start-button').click()
    await expectPlayable(page, theme)
    expect(errors).toEqual([])
  })
}

async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type === 'webgl2') return null
        return Reflect.apply(original, this, [type, ...args])
      },
    })
  })
}

test('knowledge-engine: без WebGL сразу доступно задание с полным временем', async ({ page }) => {
  await disableWebGL(page)
  const errors = await openGame(page, 'knowledge-engine')
  await expect(page.locator('.knowledge-engine-scene__canvas')).toHaveCount(0)
  await page.locator('.intro-player__start-button').click()
  await expect(page.locator('.play-question__text')).toBeVisible()
  await expectPlayable(page, 'knowledge-engine')
  expect(errors).toEqual([])
})

test('chalkboard: без WebGL сразу доступно задание с полным временем', async ({ page }) => {
  await disableWebGL(page)
  const errors = await openGame(page, 'chalkboard')
  await expect(page.locator('.chalkboard-scene__canvas')).toHaveCount(0)
  await page.locator('.intro-player__start-button').click()
  await expect(page.locator('.play-question__text')).toBeVisible()
  await expectPlayable(page, 'chalkboard')
  expect(errors).toEqual([])
})

test('beyond-the-page: интро воспроизводится без WebGL', async ({ page }) => {
  await disableWebGL(page)
  const errors = await openGame(page, 'beyond-the-page')
  await page.locator('.intro-player__start-button').click()
  await expect(page.locator('.beyond-the-page-scene__film')).toBeVisible()
  await expectPlayable(page, 'beyond-the-page')
  expect(errors).toEqual([])
})

test('beyond-the-page: сбой видео во время пролёта не блокирует первый вопрос', async ({ page }) => {
  const errors = await openGame(page, 'beyond-the-page')
  await page.locator('.intro-player__start-button').click()
  const film = page.locator('.beyond-the-page-scene__film')
  await expect(film).toBeVisible()
  await film.dispatchEvent('error')
  await expectPlayable(page, 'beyond-the-page')
  expect(errors).toEqual([])
})
