import { expect, test, type Page } from '@playwright/test'
import { pretendHardware } from './helpers/graphics'

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
// Интро идёт 7,3 с; без видеокарты кадры медленные, поэтому запас большой
const INTRO_TIMEOUT_MS = 45_000
const TEST_TIMEOUT_MS = 180_000
const LIMIT_SECONDS = 60
// Заведомо дольше всего теста: время не должно выйти посреди проверки маятника
const LONG_LIMIT_SECONDS = 1800
// Программный WebGL занимает поток надолго: допуск на первые секунды таймера
const MIN_SECONDS_AFTER_LANDING = 50
// Кадр дольше хода маятника: картинка считается спокойной, если не изменилась за это время
const STILL_MS = 5000

const QUESTIONS = ['Capital of France?', 'Capital of Italy?', 'Capital of Spain?', 'Capital of Poland?']

async function openGame(page: Page, limitSeconds = LIMIT_SECONDS) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(pretendHardware)
  await page.route('**/api/play/**', async (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/check')) return route.fulfill({ json: { correct: [0] } })
    return route.fulfill({
      json: {
        type: 'quiz',
        quiz: {
          title: 'Capitals',
          showAnswers: true,
          timer: { mode: 'limit', seconds: limitSeconds },
          version: 'v1',
          introTheme: 'mechanics',
          questions: QUESTIONS.map((text) => ({
            text,
            imageUrl: null,
            options: ['Paris', 'Rome', 'Madrid'].map((option) => ({ text: option, imageUrl: null })),
            selectCount: 1,
          })),
        },
      },
    })
  })
  await page.goto(`/play/${TOKEN}`)
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
  return errors
}

// Доля точек, которая может отличаться из-за сглаживания; сдвиг шара меняет их гораздо больше
const MAX_SAME_SHARE = 0.01
const PIXEL_TOLERANCE = 12

// Карточка полупрозрачная и заходит на маятник: без этого в снимок попала бы подсветка вариантов
const HIDE_CARD = '.intro-player__content, .intro-player__content * { visibility: hidden !important; transition: none !important; }'

// Угол сцены с кнопкой лампы и левым шаром
async function pendulumShot(page: Page) {
  const box = (await page.locator('.mechanics-scene__canvas').boundingBox())!
  const clip = { x: box.x + box.width * 0.08, y: box.y + box.height * 0.66, width: box.width * 0.13, height: box.height * 0.22 }
  return (await page.screenshot({ clip, style: HIDE_CARD, timeout: INTRO_TIMEOUT_MS })).toString('base64')
}

function changedShare(page: Page, first: string, second: string) {
  return page.evaluate(async ({ shots, tolerance }) => {
    const [a, b] = await Promise.all(shots.map(async (shot) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(shot), (char) => char.charCodeAt(0))]))
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data
    }))
    let changed = 0
    for (let index = 0; index < a!.length; index += 4) if (Math.abs(a![index]! - b![index]!) > tolerance) changed++
    return changed / (a!.length / 4)
  }, { shots: [first, second], tolerance: PIXEL_TOLERANCE })
}

async function stillShot(page: Page) {
  let previous = ''
  await expect.poll(async () => {
    const shot = await pendulumShot(page)
    const isStill = previous !== '' && await changedShare(page, shot, previous) < MAX_SAME_SHARE
    previous = shot
    return isStill
  }, { timeout: INTRO_TIMEOUT_MS, intervals: [STILL_MS] }).toBe(true)
  return previous
}

// Ответ засчитывается сразу, следующий вопрос открывается сам
const answer = (page: Page) => page.locator('.play-question__option', { hasText: 'Paris' }).click()
const forward = (page: Page) => page.locator('.play-question__arrow').last().click()
const back = (page: Page) => page.locator('.play-question__arrow').first().click()

test.describe('Интро темы «Механика»', () => {
  test('после интро вопрос появляется, время не потеряно, вариант нажимается', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT_MS)
    const errors = await openGame(page)
    await page.locator('.intro-player__start-button').click()

    await expect(page.locator('.play-question__option').first()).toBeVisible({ timeout: INTRO_TIMEOUT_MS })
    await expect(page.locator('.entrance-card--entering')).toHaveCount(0, { timeout: INTRO_TIMEOUT_MS })
    const [, seconds] = (await page.locator('.play-timer__time').innerText()).split(':').map(Number)
    expect(seconds === 0 ? LIMIT_SECONDS : seconds).toBeGreaterThanOrEqual(MIN_SECONDS_AFTER_LANDING)
    await page.locator('.play-question__option', { hasText: 'Paris' }).click()
    await expect(page.locator('.play-question__option', { hasText: 'Paris' })).toHaveAttribute('aria-pressed', 'true')
    expect(errors).toEqual([])
  })

  test('смена вопроса переводит маятник в другое положение и не задерживает ответ', async ({ page, isMobile }) => {
    test.skip(isMobile, 'На телефоне маятник закрыт карточкой')
    test.setTimeout(TEST_TIMEOUT_MS)
    const errors = await openGame(page, LONG_LIMIT_SECONDS)
    await page.locator('.intro-player__start-button').click()
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[0]!, { timeout: INTRO_TIMEOUT_MS })
    const start = await stillShot(page)

    await answer(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[1]!)
    await expect(page.locator('.play-question__option').first()).toBeEnabled()
    const onMagnet = await stillShot(page)
    expect(await changedShare(page, onMagnet, start)).toBeGreaterThan(MAX_SAME_SHARE)

    await answer(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[2]!)
    const onButton = await stillShot(page)
    expect(await changedShare(page, onButton, onMagnet)).toBeGreaterThan(MAX_SAME_SHARE)

    // Три переключения подряд: итог — другое положение
    await back(page)
    await back(page)
    await forward(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[1]!)
    expect(await changedShare(page, await stillShot(page), onMagnet)).toBeLessThan(MAX_SAME_SHARE)
    expect(errors).toEqual([])
  })

  test.describe('reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    test('вместо сцены готовый кадр, вопрос сразу', async ({ page }) => {
      const errors = await openGame(page)
      await page.locator('.intro-player__start-button').click()
      await expect(page.locator('.play-question__option').first()).toBeVisible()
      await expect(page.locator('.mechanics-scene--poster')).toBeVisible()
      expect(errors).toEqual([])
    })
  })
})
