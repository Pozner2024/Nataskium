import { expect, test, type Locator, type Page } from '@playwright/test'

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

// Язык игры берётся из браузера, а не из адреса: /en/play с русским браузером открывается по-русски
async function expectLanguage(page: Page, lang: string) {
  await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${lang}`))
}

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

const LETTERS = [...'ДОСТОПРИМЕЧА']
const WORD_SEARCH = {
  ...COMMON, type: 'wordsearch', showAnswers: false, width: 12, height: 12, allowDiagonals: false, wordCount: 3,
  grid: LETTERS.map(() => LETTERS),
}

test('поиск слов: крупные клетки листаются пальцем, слово выбирается двумя нажатиями', async ({ page }) => {
  await openGame(page, SMALL_PHONE, WORD_SEARCH)
  const cells = page.locator('.ws-board__cell')
  const zoom = page.getByRole('button', { name: 'Крупные клетки' })
  expect((await cells.first().boundingBox())!.width).toBeLessThan(28)
  const gridTop = (await page.locator('.ws-board__grid').boundingBox())!.y
  await zoom.tap()
  await expect(zoom).toHaveAttribute('aria-pressed', 'true')
  await expect(zoom).toBeFocused()
  const cell = (await cells.first().boundingBox())!
  expect(cell.width).toBeGreaterThanOrEqual(36)
  expect(cell.width).toBeLessThanOrEqual(40)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

  const frame = page.locator('.ws-board__frame')
  const scrolled = () => frame.evaluate(element => element.scrollLeft)
  const start = await scrolled()
  const touch = await page.context().newCDPSession(page)
  const y = cell.y + cell.height * 2
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 250, y }] })
  for (const x of [230, 200, 170, 140, 110]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(scrolled).toBeGreaterThan(start + 50)
  await expect(page.locator('.ws-board__cell--anchor')).toHaveCount(0)

  // Лента останавливается после свайпа. Нажатие по координатам: locator.tap сам прокрутил бы страницу
  await frame.evaluate(element => new Promise<void>((resolve) => {
    let last = -1
    const timer = setInterval(() => {
      if (element.scrollLeft === last) {
        clearInterval(timer)
        resolve()
      }
      last = element.scrollLeft
    }, 100)
  }))
  const target = (await cells.nth(8).boundingBox())!
  await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2)
  await expect(cells.nth(8)).toHaveClass(/ws-board__cell--anchor/)
  // Подсказка сменилась — сетка не сдвинулась
  expect((await page.locator('.ws-board__grid').boundingBox())!.y).toBeCloseTo(gridTop, 0)
  await zoom.tap()
  await expect(cells.nth(8)).toHaveClass(/ws-board__cell--anchor/)
  await zoom.tap()
  await expect(cells.nth(8)).toBeInViewport({ ratio: 1 })

  const request = page.waitForRequest(sent => sent.method() === 'POST' && sent.url().includes('/check'))
  await cells.nth(11).tap()
  expect((await request).postData()).toContain('"endCol":11')
})

test('поиск слов: поворот телефона в крупном виде возвращает обычную сетку', async ({ page }) => {
  await openGame(page, SMALL_PHONE, WORD_SEARCH)
  const zoom = page.locator('.ws-board__zoom')
  await zoom.tap()
  await page.locator('.ws-board__cell').nth(3).tap()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(zoom).toHaveCount(0)
  await expect(page.locator('.ws-board__grid--zoomed')).toHaveCount(0)
  await expect(page.locator('.ws-board__cell').nth(3)).toHaveClass(/ws-board__cell--anchor/)
  await page.setViewportSize(SMALL_PHONE)
  await expect(zoom).toHaveAttribute('aria-pressed', 'false')
})

test('поиск слов: в крупном виде стрелки ведут по сетке и прокручивают её', async ({ page }) => {
  await openGame(page, SMALL_PHONE, WORD_SEARCH)
  await page.locator('.ws-board__zoom').tap()
  const cells = page.locator('.ws-board__cell')
  await page.keyboard.press('Tab')
  await expect(cells.first()).toBeFocused()
  for (let step = 0; step < 11; step += 1) await page.keyboard.press('ArrowRight')
  await expect(cells.nth(11)).toBeFocused()
  await expect(cells.nth(11)).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('ArrowDown')
  await expect(cells.nth(23)).toBeFocused()
})

test('поиск слов 6×6: клетки и так крупные, кнопки нет', async ({ page }) => {
  const row = LETTERS.slice(0, 6)
  await openGame(page, SMALL_PHONE, { ...WORD_SEARCH, width: 6, height: 6, grid: row.map(() => row) })
  await expect(page.locator('.ws-board__cell').first()).toBeVisible()
  await expect(page.locator('.ws-board__zoom')).toHaveCount(0)
})

const LIMIT = { mode: 'limit', seconds: 300 }
for (const [name, body] of [
  ['сортировка', { ...COMMON, timer: LIMIT, type: 'groupsort', showAnswers: false, groups: ['Фрукты', 'Овощи', 'Ягоды', 'Грибы'], items: ['яблоко', 'груша', 'морковь', 'малина', 'лисичка'] }],
  ['анаграмма', { ...COMMON, timer: LIMIT, type: 'anagram', showAnswers: false, shuffleQuestions: false, items: [{ letters: [...'ПУТЕШЕСТВИЕ'], hint: LONG_TEXT }] }],
] as const) {
  test(`${name}: таймер остаётся на экране после прокрутки`, async ({ page }) => {
    await openGame(page, SMALL_PHONE, body)
    const timer = page.getByRole('timer')
    await expect(timer).toBeInViewport({ ratio: 1 })
    const top = (await timer.boundingBox())!.y
    const scrollTop = await page.locator('.intro-player__content').evaluate((content) => {
      content.scrollTop = content.scrollHeight
      return content.scrollTop
    })
    expect(scrollTop).toBeGreaterThan(0)
    await expect(timer).toBeInViewport({ ratio: 1 })
    expect((await timer.boundingBox())!.y).toBeCloseTo(top, 0)
  })
}

const QUIZ = {
  type: 'quiz',
  quiz: { ...COMMON, showAnswers: false, questions: [1, 2].map(number => ({ text: `Вопрос ${number}`, imageUrl: null, selectCount: 1, options: ['Да', 'Нет'].map(text => ({ text, imageUrl: null })) })) },
}

for (const lang of ['ru', 'en', 'de', 'fr']) {
  test.describe(`обложка, язык ${lang}`, () => {
    test.use({ locale: lang })

for (const introTheme of ['nataskium-night', 'chalkboard']) {
  for (const viewport of [SMALL_PHONE, SMALL_LANDSCAPE]) {
      test(`обложка ${introTheme} ${viewport.width}×${viewport.height}: «На весь экран» ничего не закрывает`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await page.route('**/api/play/**', route => route.fulfill({ json: { ...QUIZ, quiz: { ...QUIZ.quiz, introTheme } } }))
        await page.goto(`${lang === 'ru' ? '' : `/${lang}`}/play/${TOKEN}`)
        await expect(page.locator('.intro-player__console')).toBeVisible()
        await expectLanguage(page, lang)
        const control = (await page.locator('.intro-player__control').boundingBox())!
        const skip = (await page.locator('.intro-player__skip').boundingBox())!
        const card = (await page.locator('.intro-player__console').boundingBox())!
        expect(control.x).toBeGreaterThanOrEqual(0)
        expect(skip.x + skip.width).toBeLessThanOrEqual(viewport.width)
        if (viewport === SMALL_PHONE) {
          expect(control.x + control.width).toBeLessThan(skip.x)
          expect(Math.abs(control.y + control.height / 2 - skip.y - skip.height / 2)).toBeLessThanOrEqual(6)
          expect(Math.max(control.y + control.height, skip.y + skip.height)).toBeLessThanOrEqual(card.y)
          return
        }
        // На боку кнопка справа от карточки и ниже «Пропустить», надпись в одну строку
        expect(control.x).toBeGreaterThanOrEqual(card.x + card.width)
        expect(control.y).toBeGreaterThanOrEqual(skip.y + skip.height)
        expect(await page.locator('.intro-player__skip').evaluate((button) => {
          const range = document.createRange()
          range.selectNodeContents(button.firstChild!)
          return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size
        })).toBe(1)
      })
  }
}
  })
}

// Зона нажатия — ::before: размеры самой кнопки её не показывают
async function expectTapArea(page: Page, selector: string) {
  await expect(page.locator(selector)).toHaveCount(2)
  expect(await page.locator(selector).evaluateAll(arrows => arrows.every((arrow) => {
    arrow.scrollIntoView({ block: 'center' })
    const { left, top, width, height } = arrow.getBoundingClientRect()
    const [x, y] = [left + width / 2, top + height / 2]
    return [[-21, 0], [21, 0], [0, -21], [0, 21]].every(([dx, dy]) => arrow.contains(document.elementFromPoint(x + dx!, y + dy!)))
  }))).toBe(true)
}

test('стрелки ‹ › викторины и «Пропущенных букв» в тексте: зона нажатия 44px', async ({ page }) => {
  await openGame(page, SMALL_PHONE, QUIZ)
  await expectTapArea(page, '.play-question__arrow')
  await page.unroute('**/api/play/**')
  await openGame(page, SMALL_PHONE, {
    ...COMMON, type: 'missingletters', showAnswers: false, shuffleQuestions: false, answerMode: 'choices',
    content: { format: 'text', segments: ['М', 'локо и к', 'рова'], choices: [['а', 'о'], ['а', 'о']] },
  })
  await expectTapArea(page, '.text-play-stage__nav')
})

const LONG_LAST = 'Место, которое заслуживает внимания'
for (const [lang, all, check] of [['ru', 'Можно проверять', 'Проверить'], ['en', 'You can check now', 'Check'], ['de', 'Sie können jetzt prüfen', 'Prüfen'], ['fr', 'Vous pouvez vérifier', 'Vérifier']] as const) {
  test.describe(`«Проверить» на телефоне, язык ${lang}`, () => {
    test.use({ locale: lang })

  for (const last of ['Кислород', LONG_LAST]) {
    const words = ['Вода', 'Огонь', 'Земля', 'Воздух', 'Ветер', last]
    for (const [name, body, chip, target, task, tray] of [
      ['сопоставление', { type: 'matching', matching: { ...COMMON, showAnswers: false, terms: words, definitions: words.map(() => LONG_TEXT) } }, '.term-chip', '.definition-card__cell', '.matching-board__definitions', '.matching-board__tray'],
      ['пропуски', { ...COMMON, type: 'fillblanks', showAnswers: false, segments: [LONG_TEXT, ...words.map(() => ` ${LONG_TEXT}. `)], words }, '.word-chip', '.blank-slot', '.fill-blanks-board__passage', '.fill-blanks-board__tray'],
    ] as const) {
      test(`${name}, последнее слово «${last}»: «Проверить» сменяет слова, задание не сдвигается`, async ({ page }) => {
        await page.setViewportSize(SMALL_PHONE)
        await page.route('**/api/play/**', route => route.fulfill({ json: body }))
        await page.goto(`${lang === 'ru' ? '' : `/${lang}`}/play/${TOKEN}`)
        await page.locator('.intro-player__start-button').click()
        await expectLanguage(page, lang)
        const pool = page.locator(tray).locator(chip)
        const button = page.locator(tray).getByRole('button', { name: check, exact: true })
        const places = page.locator(target)
        await expect(pool).toHaveCount(words.length)
        await expect(button).toHaveCount(0)

        const place = async (index: number) => {
          await pool.first().tap()
          await places.nth(index).tap()
        }
        for (let index = 0; index < words.length - 1; index += 1) await place(index)
        await expect(button).toHaveCount(0)
        await pool.first().tap()
        await places.last().scrollIntoViewIfNeeded()
        const cell = places.last()
        const before = { y: (await page.locator(task).boundingBox())!.y, height: (await page.locator(tray).boundingBox())!.height }
        const box = (await cell.boundingBox())!
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        await expect(button).toBeEnabled()
        await expect(button).toBeInViewport({ ratio: 1 })
        expect(Math.abs((await page.locator(task).boundingBox())!.y - before.y)).toBeLessThanOrEqual(1)
        expect(Math.abs((await page.locator(tray).boundingBox())!.height - before.height)).toBeLessThanOrEqual(1)
        await expect(page.locator('[aria-live="polite"]', { hasText: all })).toHaveCount(1)
        // Слово убрано с клавиатуры: кнопка снова скрыта
        await cell.getByRole('button').press('Delete')
        await expect(button).toHaveCount(0)
        await expect(pool).toHaveCount(1)
      })
    }
  }
  })
}

const THREE_WORDS = ['Вода', 'Огонь', 'Земля']
const PLACING_GAMES = [
  ['сопоставление', { type: 'matching', matching: { ...COMMON, showAnswers: false, terms: THREE_WORDS, definitions: ['Течёт', 'Горит', 'Вертится'] } }, '.term-chip', '.definition-card', '.definition-card__cell', '.matching-board__tray'],
  ['пропуски', { ...COMMON, type: 'fillblanks', showAnswers: false, segments: ['Течёт ', '. Горит ', '. Вертится ', '.'], words: THREE_WORDS }, '.word-chip', '.blank-slot', '.blank-slot', '.fill-blanks-board__tray'],
] as const

async function placeAll(page: Page, tray: string, chip: string, target: string) {
  for (let index = 0; index < THREE_WORDS.length; index += 1) {
    await page.locator(tray).locator(chip).first().tap()
    await page.locator(target).nth(index).tap()
  }
  await expect(page.locator(tray).locator(chip)).toHaveCount(0)
}

async function dragByFinger(page: Page, source: Locator, destination: Locator) {
  const from = (await source.boundingBox())!
  const to = (await destination.boundingBox())!
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  const end = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
  const touch = await page.context().newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
  for (const share of [0.2, 0.5, 0.8, 1]) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share }] })
  }
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

for (const [name, body, chip, place, target, tray] of PLACING_GAMES) {
  test(`${name}: всё расставлено на боку, после поворота полоса не выше обычной`, async ({ page }) => {
    await openGame(page, SMALL_LANDSCAPE, body)
    await placeAll(page, tray, chip, target)
    await page.setViewportSize(SMALL_PHONE)
    await expect(page.locator(tray).getByRole('button', { name: 'Проверить', exact: true })).toBeVisible()
    expect((await page.locator(tray).boundingBox())!.height).toBeLessThanOrEqual(116)
  })

  test(`${name}: слово возвращено пальцем, фокус переходит с «Проверить» в освободившееся место`, async ({ page }) => {
    await openGame(page, SMALL_PHONE, body)
    await placeAll(page, tray, chip, target)
    const check = page.locator(tray).getByRole('button', { name: 'Проверить', exact: true })
    await expect(check).toBeFocused()
    await dragByFinger(page, page.locator(place).first().locator(chip), page.locator(tray))
    await expect(check).toHaveCount(0)
    await expect(page.locator(place).first().getByRole('button')).toBeFocused()
  })

  test(`${name}: слово перенесено пальцем на занятое место, фокус переходит в пустое`, async ({ page }) => {
    await openGame(page, SMALL_PHONE, body)
    await placeAll(page, tray, chip, target)
    await dragByFinger(page, page.locator(place).first().locator(chip), page.locator(place).nth(1).locator(chip))
    await expect(page.locator(tray).locator(chip)).toHaveCount(1)
    await expect(page.locator(place).first().getByRole('button')).toBeFocused()
  })
}

test('поиск слов: лупа в фокусе исчезла при повороте — фокус на текущей клетке', async ({ page }) => {
  await openGame(page, SMALL_PHONE, WORD_SEARCH)
  const zoom = page.locator('.ws-board__zoom')
  await zoom.tap()
  await page.locator('.ws-board__cell').nth(3).tap()
  await zoom.tap()
  await expect(zoom).toBeFocused()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(zoom).toHaveCount(0)
  await expect(page.locator('.ws-board__cell').nth(3)).toBeFocused()
})

for (const introTheme of ['nataskium-night', 'chalkboard']) {
  test(`обложка ${introTheme} без полного экрана (iPhone): слева нет пустого места под кнопку`, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }))
    await page.setViewportSize(SMALL_PHONE)
    await page.route('**/api/play/**', route => route.fulfill({ json: { ...QUIZ, quiz: { ...QUIZ.quiz, introTheme } } }))
    await page.goto(`/play/${TOKEN}`)
    await expect(page.locator('.intro-player__console')).toBeVisible()
    await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
    await expect(page.locator('.intro-player__control')).toHaveCount(0)
    const padding = await page.locator('.intro-player__top').evaluate(row => parseFloat(getComputedStyle(row).paddingLeft))
    expect(padding).toBeLessThanOrEqual(20)
  })
}
