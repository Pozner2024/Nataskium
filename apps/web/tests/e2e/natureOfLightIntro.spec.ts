import { expect, test, type Page } from '@playwright/test'
import { pretendHardware } from './helpers/graphics'

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
// Интро идёт 7,5 с; без видеокарты кадры медленные, поэтому запас большой
const INTRO_TIMEOUT_MS = 45_000
const TEST_TIMEOUT_MS = 120_000
const LIMIT_SECONDS = 60
const LONG_LIMIT_SECONDS = 600
// Программный WebGL занимает поток надолго: допуск на первые секунды таймера
const MIN_SECONDS_AFTER_LANDING = 50

const QUESTIONS = ['Capital of France?', 'Capital of Italy?', 'Capital of Spain?', 'Capital of Poland?']

async function openGame(page: Page, seconds = LIMIT_SECONDS) {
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
          timer: { mode: 'limit', seconds },
          version: 'v1',
          introTheme: 'nature-of-light',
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

// 1 — радуга слева, −1 — справа
const turn = (page: Page) => page.locator('.rainbow-layer__part').last().evaluate((fan: HTMLElement) => Number(/scaleX\((.+?)\)/.exec(fan.style.transform)?.[1]))

// Ответ засчитывается сразу, следующий вопрос открывается сам
const answer = (page: Page) => page.locator('.play-question__option', { hasText: 'Paris' }).click()
const forward = (page: Page) => page.locator('.play-question__arrow').last().click()
const back = (page: Page) => page.locator('.play-question__arrow').first().click()

test.describe('Интро темы «Природа света»', () => {
  test('после интро вопрос появляется, время не потеряно, вариант нажимается, сцена больше не рисуется', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT_MS)
    const errors = await openGame(page)
    await page.locator('.intro-player__start-button').click()

    await expect(page.locator('.play-question__option').first()).toBeVisible({ timeout: INTRO_TIMEOUT_MS })
    const [, seconds] = (await page.locator('.play-timer__time').innerText()).split(':').map(Number)
    expect(seconds === 0 ? LIMIT_SECONDS : seconds).toBeGreaterThanOrEqual(MIN_SECONDS_AFTER_LANDING)
    await expect(page.locator('.nature-of-light-scene--lit')).toBeVisible()
    await expect(page.locator('.nature-of-light-scene__canvas--visible')).toHaveCount(0)
    await answer(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[1]!)
    expect(errors).toEqual([])
  })

  test('смена вопроса переводит радугу на другую сторону и не задерживает ответ', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT_MS)
    const errors = await openGame(page, LONG_LIMIT_SECONDS)
    await page.locator('.intro-player__start-button').click()
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[0]!, { timeout: INTRO_TIMEOUT_MS })
    expect(await turn(page)).toBe(1)

    await answer(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[1]!)
    await expect(page.locator('.play-question__option').first()).toBeEnabled()
    await expect.poll(() => turn(page)).toBe(-1)

    await back(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[0]!)
    await expect.poll(() => turn(page)).toBe(1)

    // Три переключения подряд: итог — другая сторона
    await forward(page)
    await back(page)
    await forward(page)
    await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[1]!)
    await expect.poll(() => turn(page)).toBe(-1)
    expect(errors).toEqual([])
  })

  test.describe('reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    test('вместо сцены готовый кадр, вопрос сразу, радуга при смене вопроса стоит на месте', async ({ page }) => {
      const errors = await openGame(page)
      await expect(page.locator('.nature-of-light-scene__poster')).toBeVisible()
      await page.locator('.intro-player__start-button').click()
      await expect(page.locator('.play-question__option').first()).toBeVisible()
      await expect(page.locator('.nature-of-light-scene--lit')).toBeVisible()
      await answer(page)
      await expect(page.locator('.play-question__text')).toHaveText(QUESTIONS[1]!)
      expect(await turn(page)).toBe(1)
      expect(errors).toEqual([])
    })

    test('разбор ответов лежит на полупрозрачной карточке, а не прямо на радуге', async ({ page }) => {
      await page.route('**/api/play/**', (route) => {
        const path = new URL(route.request().url()).pathname
        if (path.endsWith('/check')) return route.fulfill({ json: { correct: true } })
        if (path.endsWith('/finish')) {
          return route.fulfill({ json: { result: { percent: 100, grade: null, correctCount: 1, partialCount: 0, totalCount: 1 }, review: [{ correct: true, answer: true }] } })
        }
        return route.fulfill({
          json: {
            type: 'truefalse',
            trueFalse: { title: 'Capitals', showAnswers: true, shuffleQuestions: false, timer: { mode: 'none' }, version: 'v1', introTheme: 'nature-of-light', statements: ['Paris is the capital of France'] },
          },
        })
      })
      await page.goto(`/play/${TOKEN}`)
      await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
      await page.locator('.intro-player__start-button').click()
      await page.locator('.answer-buttons__button').first().click()
      const result = page.locator('.true-false-result')
      await expect(result).toContainText('Paris is the capital of France')
      await expect(result).toHaveCSS('background-color', 'rgba(248, 249, 250, 0.78)')
    })
  })
})
