import { expect, test, type Page } from '@playwright/test'

// На сервере без видеокарты полёта нет, сразу снимок страницы, поэтому холст здесь не проверяется.
// В остальных темах холст после интро исчезает (numberThemesIntro.spec.ts), у «Бабочки» он остаётся фоном игры
const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
const TIMEOUT = 45_000
const LIMIT_SECONDS = 60
const MIN_SECONDS_LEFT = 55

test.describe.configure({ timeout: 90_000 })

async function openGame(page: Page) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/play/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/check')) return route.fulfill({ json: { correct: [0] } })
    if (path.endsWith('/finish')) return route.fulfill({ json: { result: { percent: 100, grade: '5', correctCount: 2, partialCount: 0, totalCount: 2 } } })
    return route.fulfill({ json: {
      type: 'quiz',
      quiz: {
        title: 'Capitals', showAnswers: true, timer: { mode: 'limit', seconds: LIMIT_SECONDS }, version: 'v1', introTheme: 'butterfly',
        questions: ['Capital of France?', 'Capital of Italy?'].map((text, index) => ({
          text, imageUrl: null, selectCount: 1,
          options: (index === 0 ? ['Paris', 'Rome'] : ['Rome', 'Paris']).map(option => ({ text: option, imageUrl: null })),
        })),
      },
    } })
  })
  await page.goto(`/play/${TOKEN}`)
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
  return errors
}

async function expectPlayable(page: Page) {
  await expect(page.locator('.play-question__text')).toHaveText('Capital of France?', { timeout: TIMEOUT })
  await expect(page.locator('.entrance-card--entering')).toHaveCount(0, { timeout: TIMEOUT })
  const [minutes = 0, seconds = 0] = (await page.locator('.play-timer__time').innerText()).split(':').map(Number)
  expect(minutes * 60 + seconds).toBeGreaterThanOrEqual(MIN_SECONDS_LEFT)
  await page.getByRole('button', { name: 'Paris', exact: true }).click()
  await expect(page.locator('.play-question__text')).toHaveText('Capital of Italy?')
  await page.getByRole('button', { name: 'Rome', exact: true }).click()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
}

test('butterfly: интро, таймер, два вопроса и результат', async ({ page }) => {
  const errors = await openGame(page)
  await page.locator('.intro-player__start-button').click()
  await expectPlayable(page)
  expect(errors).toEqual([])
})

test('butterfly: пропуск не блокирует игру', async ({ page }) => {
  const errors = await openGame(page)
  await page.locator('.intro-player__skip').click()
  await expectPlayable(page)
  expect(errors).toEqual([])
})

test('butterfly: reduced motion сразу открывает задание', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors = await openGame(page)
  await page.locator('.intro-player__start-button').click()
  await expectPlayable(page)
  await expect(page.locator('.butterfly-scene__canvas')).toHaveCount(0)
  expect(errors).toEqual([])
})
