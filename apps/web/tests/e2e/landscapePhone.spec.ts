import { expect, test, type Page } from '@playwright/test'
import { TEST_IMAGE_URL } from './helpers/site'

// Анимации вылета здесь не проверяются
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA'
// 750 — столько даёт странице Safari на iPhone с вырезом, 667 — iPhone SE
const LANDSCAPE_PHONES = [
  { width: 844, height: 390 },
  { width: 750, height: 340 },
  { width: 667, height: 375 },
]
// Колонки таймера и кнопок по бокам
const MAX_SIDE_COLUMNS = 200
// Одно слово: на карточке не должно рваться на две строки
const LONG_CARD_TEXT = 'Германия'
// Поле начинается ниже края области прокрутки, поэтому центры немного расходятся
const MAX_CENTER_SHIFT = 40
type Viewport = (typeof LANDSCAPE_PHONES)[number]
const COMMON = {
  title: 'Столицы',
  showAnswers: false,
  version: 'v1',
  timer: { mode: 'limit', seconds: 300 },
  introTheme: 'nataskium-night',
}
const OPTIONS = ['Париж', 'Рим', 'Берлин', 'Мадрид'].map((text) => ({ text, imageUrl: null }))
const TERMS = ['Париж', 'Рим', 'Берлин', 'Мадрид']

const GAMES = {
  quiz: { type: 'quiz', quiz: { ...COMMON, questions: [{ text: 'Столица Франции?', imageUrl: null, options: OPTIONS, selectCount: 1 }] } },
  matching: { type: 'matching', matching: { ...COMMON, terms: TERMS, definitions: ['Франция', 'Италия', 'Германия', 'Испания'] } },
  truefalse: { type: 'truefalse', trueFalse: { ...COMMON, shuffleQuestions: false, statements: ['Париж — столица Франции'] } },
  fillblanks: { ...COMMON, type: 'fillblanks', segments: ['Столица Франции — ', ', Италии — ', '.'], words: ['Рим', 'Париж'] },
  groupsort: { ...COMMON, type: 'groupsort', groups: ['Фрукты', 'Овощи'], items: ['яблоко', 'груша', 'морковь', 'огурец'] },
  anagram: { ...COMMON, type: 'anagram', shuffleQuestions: false, items: [{ letters: ['Р', 'М', 'И'], hint: 'Столица Италии' }] },
  crossword: {
    ...COMMON,
    type: 'crossword',
    width: 4,
    height: 3,
    words: [
      { number: 1, direction: 'across', row: 0, col: 0, length: 4, clue: 'Домашнее животное' },
      { number: 1, direction: 'down', row: 0, col: 0, length: 3, clue: 'Морское млекопитающее' },
      { number: 2, direction: 'down', row: 0, col: 2, length: 3, clue: 'Столица Италии' },
    ],
  },
  wordsearch: {
    ...COMMON,
    type: 'wordsearch',
    width: 6,
    height: 6,
    allowDiagonals: false,
    grid: ['КОШКАИ', 'ИВАНОВ', 'ТРЕЛЬЯ', 'СОБАКА', 'МЫШЬЯК', 'ЛИСАОН'].map((row) => [...row]),
    wordCount: 3,
  },
  rankorder: {
    ...COMMON,
    type: 'rankorder',
    isGraded: true,
    prompt: 'По возрастанию',
    startLabel: 'Мало',
    endLabel: 'Много',
    items: ['Два', 'Один', 'Три'].map((text) => ({ text, imageUrl: null })),
  },
  shortanswer: { ...COMMON, type: 'shortanswer', shuffleQuestions: false, questions: [{ text: 'Столица Франции?', imageUrl: null }] },
  missingletters: {
    ...COMMON,
    type: 'missingletters',
    shuffleQuestions: false,
    answerMode: 'choices',
    content: {
      format: 'words',
      items: [
        { segments: ['м', 'локо'], hint: 'Белый напиток', imageUrl: null, choices: [['а', 'о', 'е']] },
        { segments: ['к', 'рова'], hint: 'Даёт молоко', imageUrl: null, choices: [['а', 'о', 'у']] },
      ],
    },
  },
  flippairs: {
    type: 'flippairs',
    title: COMMON.title,
    version: COMMON.version,
    timer: COMMON.timer,
    introTheme: COMMON.introTheme,
    cards: [0, 1, 0, 1].map((pairId) => ({ pairId, text: TERMS[pairId], imageUrl: null })),
  },
  puzzle: {
    type: 'puzzle',
    title: COMMON.title,
    version: COMMON.version,
    timer: COMMON.timer,
    introTheme: COMMON.introTheme,
    size: 3,
    imageUrl: TEST_IMAGE_URL,
  },
  combo: { ...COMMON, type: 'combo', shuffleQuestions: false, blocks: ['Париж — столица Франции', 'Рим — столица Испании'].map((statement) => ({ kind: 'truefalse', statement })) },
}

async function openGame(page: Page, body: object, viewport: Viewport) {
  await page.route('**/api/play/**', (route) => route.fulfill({ json: body }))
  await page.setViewportSize(viewport)
  await page.goto(`/play/${TOKEN}`)
}

// Кнопки игры, которые нельзя нажать: после прокрутки к ним сверху лежит что-то другое (кнопки проигрывателя, таймер, лоток слов)
function coveredButtons(page: Page) {
  return page.locator('.intro-player__content').evaluate((content) => {
    const covered: string[] = []
    for (const button of content.querySelectorAll('button')) {
      if (button.getClientRects().length === 0) continue
      button.scrollIntoView({ block: 'center', behavior: 'instant' })
      const { left, top, width, height } = button.getBoundingClientRect()
      for (const x of [left + 4, left + width / 2, left + width - 4]) {
        const hit = document.elementFromPoint(x, top + height / 2)
        if (!hit || (!button.contains(hit) && !hit.contains(button))) covered.push(button.innerText || button.className)
      }
    }
    return covered
  })
}

// У настольного браузера видимая полоса прокрутки сужает поле, на телефоне её нет
test.skip(({ isMobile }) => !isMobile, 'Раскладка телефона')

for (const viewport of LANDSCAPE_PHONES) {
  test.describe(`Телефон на боку (${viewport.width}×${viewport.height})`, () => {
    for (const [name, body] of Object.entries(GAMES)) {
      test(`${name}: поле во всю ширину, кнопки игры не перекрыты`, async ({ page }) => {
        await openGame(page, body, viewport)
        await page.locator('.intro-player__start-button').click()
        const content = page.locator('.intro-player__content')
        await expect(content.locator('button').first()).toBeVisible()

        const width = await content.evaluate((element) => {
          const { paddingLeft, paddingRight } = getComputedStyle(element)
          return element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)
        })
        expect(width).toBeGreaterThanOrEqual(viewport.width - MAX_SIDE_COLUMNS)
        expect(await coveredButtons(page)).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      })
    }

    test('тема «Механика»: кнопки игры не перекрыты', async ({ page }) => {
      await openGame(page, { type: 'quiz', quiz: { ...GAMES.quiz.quiz, introTheme: 'mechanics' } }, viewport)
      await expect(page.locator('.intro-player__start-button')).toBeInViewport({ ratio: 1 })
      await page.locator('.intro-player__start-button').click()
      await expect(page.locator('.play-question__option').first()).toBeVisible()
      expect(await coveredButtons(page)).toEqual([])
    })

    test('тема «Природа света»: кнопки игры не перекрыты', async ({ page }) => {
      await openGame(page, { type: 'quiz', quiz: { ...GAMES.quiz.quiz, introTheme: 'nature-of-light' } }, viewport)
      await expect(page.locator('.intro-player__start-button')).toBeInViewport({ ratio: 1 })
      await page.locator('.intro-player__start-button').click()
      await expect(page.locator('.play-question__option').first()).toBeVisible()
      expect(await coveredButtons(page)).toEqual([])
    })

    test('тема «Меловая доска», итог: «Пройти ещё раз» не под кнопками проигрывателя, стрелка сбоку', async ({ page }) => {
      const statements = Array.from({ length: 4 }, (_, index) => `Утверждение ${index + 1}`)
      const body = { type: 'truefalse', trueFalse: { ...COMMON, showAnswers: true, introTheme: 'chalkboard', shuffleQuestions: false, statements } }
      const result = { percent: 100, grade: null, correctCount: 4, partialCount: 0, totalCount: 4 }
      await page.route('**/api/play/**', (route) => {
        const { pathname } = new URL(route.request().url())
        if (pathname.endsWith('/check')) return route.fulfill({ json: { correct: true } })
        if (pathname.endsWith('/finish')) return route.fulfill({ json: { result, review: statements.map(() => ({ correct: true, answer: true })) } })
        return route.fulfill({ json: body })
      })
      await page.setViewportSize(viewport)
      await page.goto(`/play/${TOKEN}`)
      await page.locator('.intro-player__start-button').click()
      for (const statement of statements) {
        await expect(page.locator('.intro-player__content')).toContainText(statement)
        await page.locator('.answer-buttons__button').first().click()
      }
      const again = page.locator('.true-false-result button').first()
      await expect(again).toBeVisible()
      const arrow = (await page.locator('.intro-player__more-button').boundingBox())!
      expect(arrow.x + arrow.width).toBeLessThanOrEqual((await again.boundingBox())!.x)
      expect(await coveredButtons(page)).toEqual([])
    })

    for (const title of [COMMON.title, 'Столицы европейских государств и их достопримечательности']) {
      test(`стартовый экран «${title}»: «Начать» видна без прокрутки`, async ({ page }) => {
        await openGame(page, { type: 'quiz', quiz: { ...GAMES.quiz.quiz, title } }, viewport)
        await expect(page.locator('.intro-player__start-button')).toBeInViewport({ ratio: 1 })
      })
    }

    // 48 символов: длиннее обычного заголовка, но ещё не «длинный» (от 51)
    for (const introTheme of ['nataskium-night', 'stereometry', 'probability-light', 'mechanics', 'nature-of-light']) {
      test(`стартовый экран «${introTheme}», заголовок в несколько строк: «Начать» видна без прокрутки`, async ({ page }) => {
        const title = 'Столицы европейских государств и крупные города.'
        await openGame(page, { type: 'quiz', quiz: { ...GAMES.quiz.quiz, title, introTheme } }, viewport)
        await expect(page.locator('.intro-player__start-button')).toBeInViewport({ ratio: 1 })
      })
    }

    test('flippairs, карточек 24: найденная пара летит в видимую часть поля', async ({ page }) => {
      const cards = Array.from({ length: 24 }, (_, index) => ({
        pairId: Math.floor(index / 2),
        text: LONG_CARD_TEXT,
        imageUrl: null,
      }))
      await openGame(page, { ...GAMES.flippairs, cards }, viewport)
      await page.locator('.intro-player__start-button').click()
      const first = page.locator('.flip-pairs-board__card').first()
      await expect(first).toBeVisible()
      const centerAtRest = await first.evaluate((card) => {
        card.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        const { top, height } = card.getBoundingClientRect()
        return top + height / 2
      })
      await first.click()
      await page.locator('.flip-pairs-board__card').nth(1).click()
      await expect(page.locator('.flip-pairs-board__card--just-matched')).toHaveCount(2)

      const flyY = await first.evaluate((card) => parseFloat(card.style.getPropertyValue('--fly-y')))
      const visibleCenter = await page.locator('.intro-player__content').evaluate((content) => {
        const { top, height } = content.getBoundingClientRect()
        return top + height / 2
      })
      expect(Math.abs(centerAtRest + flyY - visibleCenter)).toBeLessThanOrEqual(MAX_CENTER_SHIFT)
    })

    for (const pairs of [6, 8, 10, 12]) {
      test(`flippairs, карточек ${pairs * 2}: слова помещаются на карточках`, async ({ page }) => {
        const cards = Array.from({ length: pairs * 2 }, (_, index) => ({
          pairId: index % pairs,
          text: LONG_CARD_TEXT,
          imageUrl: null,
        }))
        await openGame(page, { ...GAMES.flippairs, cards }, viewport)
        await page.locator('.intro-player__start-button').click()
        await expect(page.locator('.flip-pairs-board__card')).toHaveCount(pairs * 2)

        const broken = await page.locator('.flip-pairs-board__text').evaluateAll((texts) => texts.filter((text) => {
          const range = document.createRange()
          range.selectNodeContents(text)
          const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)))
          return lines.size > 1 || text.scrollWidth > text.clientWidth
        }).length)
        expect(broken).toBe(0)
      })
    }
  })
}
