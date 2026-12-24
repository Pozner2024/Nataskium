import { expect, test } from '@playwright/test'
import type { ActivityKind, PlayPuzzleResponse } from '@nataskium/shared/schemas'
import { signInOnReload, waitForHydration } from './helpers/fillBlanks'
import { TEST_IMAGE_URL } from './helpers/site'

const formatPaths = {
  quiz: 'quiz',
  matching: 'matching',
  truefalse: 'true-false',
  fillblanks: 'fill-blanks',
  groupsort: 'group-sort',
  anagram: 'anagram',
  flippairs: 'flip-pairs',
  crossword: 'crossword',
  wordsearch: 'word-search',
  rankorder: 'rank-order',
  shortanswer: 'short-answer',
  missingletters: 'missing-letters',
  puzzle: 'puzzle',
  combo: 'combo',
} satisfies Record<ActivityKind, string>

test('в каждом конструкторе свой совет и иллюстрация на листе в клетку', async ({ page }, testInfo) => {
  // Открывает все 14 конструкторов подряд
  test.slow()
  await signInOnReload(page)
  await page.route('**/api/library/groups', route => route.fulfill({ json: { groups: [] } }))
  if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
  const tips = new Set<string>()
  const timerTips = new Set<string>()
  for (const [kind, path] of Object.entries(formatPaths)) {
    await page.goto(`/teacher/${path}/new`)
    await waitForHydration(page)
    const sheet = page.getByRole('complementary', { name: 'Шпаргалка', exact: true })
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveAttribute('data-kind', kind)
    await expect(sheet.locator('svg')).toBeVisible()
    const paragraphs = sheet.locator('p')
    await expect(paragraphs).toHaveCount(kind === 'puzzle' ? 2 : 3)
    const tip = (await paragraphs.allInnerTexts()).join(' ').trim()
    if (kind === 'quiz') await expect(paragraphs.nth(2)).toContainText('выставлять ли оценку')
    if (testInfo.project.name === 'desktop') {
      const guide = (await sheet.boundingBox())!
      const side = (await page.locator('.editor-workspace__aside').boundingBox())!
      expect(Math.abs(side.y - guide.y)).toBeLessThanOrEqual(1)
      expect(side.x).toBeGreaterThan(guide.x + guide.width)
    }
    expect(tip.length).toBeGreaterThan(24)
    tips.add(tip)
    const metrics = await sheet.evaluate(el => ({
      scrollWidth: document.documentElement.scrollWidth,
      windowWidth: window.innerWidth,
      background: getComputedStyle(el).backgroundImage,
    }))
    expect(metrics.background).toContain('linear-gradient')
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.windowWidth)
    const defaults = page.locator('.activity-settings__cheat-sheet--defaults')
    if (['puzzle', 'flippairs'].includes(kind)) {
      await expect(defaults).toHaveCount(0)
    } else {
      await expect(defaults).toBeVisible()
      await expect(defaults).toContainText('оценка не будет выставляться')
      await expect(defaults).toContainText('«Nataskium: ночь»')
      await expect(defaults).toContainText('По умолчанию таймер выключен, поэтому время выполнения задания не ограничено.')
      await expect(page.locator('input[name="quiz-timer"][value="none"]')).toBeChecked()
      await expect(page.locator('#quiz-show-answers')).toBeChecked()
      await expect(page.locator('#quiz-grading')).not.toBeChecked()
      if (kind === 'quiz') {
        await expect(defaults).toContainText('вопросы в том порядке, в котором вы их добавили')
        await expect(page.locator('#quiz-shuffle-questions')).not.toBeChecked()
      }
      if (kind === 'matching') await expect(defaults).not.toContainText('в порядке')
    }
    await expect(page.locator('input[name="quiz-style"][value="nataskium-night"]')).toBeChecked()
    const timerGroup = page.getByRole('group', { name: 'Таймер', exact: true })
    const styleGroup = page.getByRole('group', { name: 'Визуальный стиль', exact: true })
    const timerGuide = timerGroup.locator('legend + .activity-settings__cheat-sheet')
    const styleGuide = styleGroup.locator('legend + .activity-settings__cheat-sheet')
    await expect(timerGuide.locator('strong')).toHaveText('Шпаргалка')
    await expect(styleGuide.locator('strong')).toHaveText('Шпаргалка')
    await expect(styleGuide.locator('p')).toContainText('Выберите, в каком оформлении откроется задание. Учащийся при желании сможет переключить тему у себя, но по умолчанию задание для учащихся будет открываться в выбранном вами оформлении.')
    await expect(timerGroup.locator('legend + .activity-settings__cheat-sheet + label input')).toHaveCount(1)
    await expect(styleGroup.locator('legend + .activity-settings__cheat-sheet + label input')).toHaveCount(1)
    await expect(timerGuide).toBeVisible()
    await expect(timerGuide).toContainText('Секундомер покажет время выполнения задания')
    timerTips.add(await timerGuide.locator('p').innerText())
    if (kind === 'quiz') await expect(timerGuide).toContainText('Без таймера викторину можно проходить сколько угодно по времени.')
    if (kind === 'crossword') await expect(timerGuide).toContainText('Без таймера кроссворд можно разгадывать')
    if (kind === 'puzzle') {
      expect(tip).toContain('выберите размер сетки и визуальный стиль, затем нажмите «Сохранить»')
      expect(tip).not.toContain('Секундомер')
      await sheet.screenshot({ path: testInfo.outputPath('Nataskium-Пазлы-Шпаргалка.png') })
    }
  }
  expect(tips.size).toBe(Object.keys(formatPaths).length)
  expect(timerTips.size).toBe(Object.keys(formatPaths).length)
})

test('ученику шпаргалка из конструктора не показывается', async ({ page }) => {
  const puzzle: PlayPuzzleResponse = {
    type: 'puzzle',
    title: 'Пробный пазл',
    imageUrl: TEST_IMAGE_URL,
    size: 5,
    version: 'v1',
    introTheme: 'nataskium-day',
    timer: { mode: 'none' },
  }
  await page.route('**/api/play/**', route => route.fulfill({ json: puzzle }))
  await page.goto(`/play/${'J'.repeat(22)}`)
  await waitForHydration(page)
  await page.locator('.intro-player__skip').click()
  await expect(page.locator('.puzzle-board__piece')).toHaveCount(25, { timeout: 15_000 })
  await expect(page.locator('.editor-cheat-sheet')).toHaveCount(0)
})

test('шпаргалка использует полную ширину для текста на телефоне', async ({ page }, testInfo) => {
  await signInOnReload(page)
  await page.route('**/api/library/groups', route => route.fulfill({ json: { groups: [] } }))
  await page.goto('/teacher/puzzle/new')
  await waitForHydration(page)
  const sheet = page.getByRole('complementary', { name: 'Шпаргалка', exact: true })
  const isPhone = testInfo.project.name === 'phone'
  const copyText = sheet.locator('.editor-cheat-sheet__copy')
  if (isPhone) {
    await expect(copyText).toBeHidden()
    await sheet.getByRole('button', { name: 'Шпаргалка' }).click()
  }
  await expect(copyText).toBeVisible()
  for (const width of (isPhone ? [320, 375] : [768, 1280, 1440])) {
    await page.setViewportSize({ width, height: 900 })
    const label = (await sheet.locator(isPhone ? '.editor-cheat-sheet__toggle' : '.editor-cheat-sheet__label').boundingBox())!
    const copy = (await sheet.locator('.editor-cheat-sheet__copy').boundingBox())!
    const art = (await sheet.locator('svg').boundingBox())!
    const paper = (await sheet.boundingBox())!
    expect(copy.x + copy.width).toBeLessThan(paper.x + paper.width)
    expect(copy.y + copy.height).toBeLessThan(paper.y + paper.height)
    expect(art.x).toBeGreaterThan(label.x)
    if (width < 768) {
      expect(copy.y).toBeGreaterThan(art.y + art.height)
      expect(copy.x + copy.width).toBeGreaterThanOrEqual(art.x + art.width - 1)
    } else {
      expect(art.x).toBeGreaterThan(copy.x + copy.width)
      if (width >= 1200) expect(art.x - copy.x - copy.width).toBeLessThanOrEqual(13)
    }
    await sheet.screenshot({ path: testInfo.outputPath(`Nataskium-Шпаргалка-${width}.png`) })
  }
})

test('панель настроек пазла начинается на уровне шпаргалки на компьютере', async ({ page }, testInfo) => {
  await signInOnReload(page)
  await page.route('**/api/library/groups', route => route.fulfill({ json: { groups: [] } }))
  const phone = testInfo.project.name === 'phone'
  await page.setViewportSize({ width: phone ? 375 : 1440, height: 900 })
  await page.goto('/teacher/puzzle/new')
  await waitForHydration(page)
  const guide = (await page.getByRole('complementary', { name: 'Шпаргалка', exact: true }).boundingBox())!
  const settings = (await page.locator('.editor-workspace__aside').boundingBox())!
  const fields = (await page.locator('.editor-workspace__meta').boundingBox())!
  expect(guide.y + guide.height).toBeLessThan(fields.y)
  if (phone) {
    expect(settings.y).toBeGreaterThan(fields.y + fields.height)
  } else {
    expect(Math.abs(settings.y - guide.y)).toBeLessThanOrEqual(1)
    expect(settings.x).toBeGreaterThan(guide.x + guide.width)
  }
  await expect(page.getByRole('button', { name: 'Сохранить', exact: true })).toBeVisible()
})


test('на компьютере настройки прокручиваются вместе со страницей', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'Проверка двухколоночной раскладки')
  await signInOnReload(page)
  await page.route('**/api/library/groups', route => route.fulfill({ json: { groups: [] } }))
  await page.setViewportSize({ width: 1440, height: 640 })
  await page.goto('/teacher/quiz/new')
  await waitForHydration(page)
  const settings = page.locator('.editor-workspace__settings')
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  const before = await settings.evaluate(el => ({
    pageY: window.scrollY,
    internalOverflow: el.scrollHeight - el.clientHeight,
  }))
  expect(before.internalOverflow).toBeLessThanOrEqual(1)
  await save.scrollIntoViewIfNeeded()
  await expect(save).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before.pageY)
  expect(await settings.evaluate(el => el.scrollTop)).toBe(0)
})


test('добавление вопросов не растягивает правую панель', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'Проверка двухколоночной раскладки')
  await signInOnReload(page)
  await page.route('**/api/library/groups', route => route.fulfill({ json: { groups: [] } }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/teacher/quiz/new')
  await waitForHydration(page)
  await page.evaluate(() => document.fonts.ready)
  const add = page.getByRole('button', { name: '+ Добавить вопрос', exact: true })
  const main = page.locator('.editor-workspace__main')
  const aside = page.locator('.editor-workspace__aside')
  const settings = page.locator('.editor-workspace__settings')
  const settingsHeight = (await settings.boundingBox())!.height

  // После первого изменения может появиться сообщение о несохранённом задании.
  await add.click()
  const mainHeight = (await main.boundingBox())!.height
  const asideHeight = (await aside.boundingBox())!.height
  await add.click()
  await add.click()
  await expect.poll(async () => (await main.boundingBox())!.height).toBeGreaterThan(mainHeight)
  expect(Math.abs((await aside.boundingBox())!.height - asideHeight)).toBeLessThanOrEqual(1)
  expect(Math.abs((await settings.boundingBox())!.height - settingsHeight)).toBeLessThanOrEqual(1)
})
