import { expect, test, type Page } from '@playwright/test'
import { DEFAULT_PUZZLE_SIZE, PUZZLE_SIZES, puzzleInputSchema, type PlayPuzzleResponse, type PuzzleSize } from '@nataskium/shared/schemas'
import { ACTIVITY_ID, CREATED_AT, signInOnReload, waitForHydration } from './helpers/fillBlanks'
import { TEST_IMAGE_URL } from './helpers/site'

const TOKEN = 'J'.repeat(22)
const IMAGE = { id: '39a08624-a9b9-466f-a049-337c87003ba0', url: TEST_IMAGE_URL }
const PHONE_VIEWPORT = { width: 375, height: 812 }
const INTRO_TIMEOUT_MS = 15_000

test('Пазлы — выбор шаблона, кадрирование, предпросмотр и ссылка', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'phone') await page.setViewportSize(PHONE_VIEWPORT)
  await signInOnReload(page)
  await page.route('**/api/library/groups', (route) => route.fulfill({ json: { groups: [] } }))
  await page.route('**/api/quiz-images', (route) => route.fulfill({ json: { image: IMAGE } }))
  await page.route('**/api/puzzles', (route) => {
    const body = puzzleInputSchema.parse(route.request().postDataJSON())
    expect(body.content).toEqual({ imageId: IMAGE.id, size: 5 })
    return route.fulfill({
      status: 201,
      json: {
        ...body, id: ACTIVITY_ID, imageUrl: IMAGE.url, shareToken: TOKEN, joinCode: '1234',
        createdAt: CREATED_AT, updatedAt: CREATED_AT,
      },
    })
  })
  await page.goto('/teacher/create')
  await waitForHydration(page)
  await page.getByRole('button', { name: /Пазлы/ }).click()
  await expect(page).toHaveURL(/\/teacher\/puzzle\/new$/)
  await page.locator('#puzzle-title').fill('Нат')
  await page.locator('.image-field__input').setInputFiles('public/apple-touch-icon.png')
  await page.locator('.image-crop__done').click()
  const outlines = page.locator('.puzzle-editor__preview > path')
  await expect(outlines).toHaveCount(9)
  await page.getByText('5 × 5', { exact: true }).click()
  await expect(outlines).toHaveCount(25)
  const overflow = await page.locator('.puzzle-editor__sizes').evaluate(el => el.scrollWidth - el.clientWidth)
  expect(overflow).toBe(0)
  await page.locator('.puzzle-editor__card').screenshot({ path: testInfo.outputPath('editor.png') })
  await page.locator('.puzzle-editor__save').click()
  await expect(page).toHaveURL(new RegExp(`/teacher/puzzle/${ACTIVITY_ID}$`))
  await expect(page.locator('.puzzle-editor__notice--saved a').first()).toHaveAttribute('href', `/play/${TOKEN}`)
})

async function openPuzzle(page: Page, size: PuzzleSize) {
  const data: PlayPuzzleResponse = {
    type: 'puzzle',
    title: 'Нат',
    imageUrl: IMAGE.url,
    size,
    version: 'v1',
    introTheme: 'nataskium-night',
    timer: { mode: 'none' },
  }
  await page.route('**/api/play/**', (route) => route.fulfill({ json: data }))
  await page.goto(`/play/${TOKEN}`)
  const start = size === DEFAULT_PUZZLE_SIZE ? '.intro-player__start-button' : '.intro-player__skip'
  await page.locator(start).click()
  const pieces = page.locator('.puzzle-board__piece')
  await expect(pieces).toHaveCount(size * size, { timeout: INTRO_TIMEOUT_MS })
  await expect(pieces.first()).toBeEnabled({ timeout: INTRO_TIMEOUT_MS })
  return {
    piece: (n: number) => page.locator(`.puzzle-board__piece[data-index="${n}"]`),
    slot: (n: number) => page.locator(`.puzzle-board__slot[data-index="${n}"]`),
  }
}

for (const size of PUZZLE_SIZES) {
  test(`Пазлы ${size}×${size} — ошибка, сборка, повтор`, async ({ page }, testInfo) => {
    if (testInfo.project.name === 'phone') await page.setViewportSize(PHONE_VIEWPORT)
    const { piece, slot } = await openPuzzle(page, size)
    const result = page.locator('.puzzle-play__result')
    const board = page.locator('.puzzle-board__board')
    const tray = page.locator('.puzzle-board__tray')
    await expect(board).toBeInViewport({ ratio: 0.99 })
    const bounds = await board.boundingBox()
    const trayBounds = await tray.boundingBox()
    const pieceBounds = await piece(0).boundingBox()
    const isPhone = testInfo.project.name === 'phone'
    expect(bounds?.width).toBeGreaterThanOrEqual(isPhone ? 275 : 470)
    expect(pieceBounds?.width).toBeGreaterThanOrEqual(isPhone ? (size === 5 ? 49 : 64) : 78)
    const cutout = await piece(0).locator('.puzzle-board__cutout').boundingBox()
    expect(cutout!.width / pieceBounds!.width).toBeCloseTo(isPhone ? 1 : 1.2)
    expect(await page.locator('.intro-player__content').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
    if (!isPhone) {
      expect(trayBounds!.x).toBeGreaterThan(bounds!.x + bounds!.width)
      expect(trayBounds!.width).toBeGreaterThanOrEqual(bounds!.width * 0.94)
      await expect(tray).toBeInViewport({ ratio: 0.99 })
    }
    await page.screenshot({ path: testInfo.outputPath('board.png') })
    await piece(0).click()
    await slot(1).click()
    await expect(slot(1)).toHaveClass(/slot--wrong/)
    await expect(piece(0)).toHaveAttribute('aria-pressed', 'true')
    await slot(0).click()
    await expect(piece(0)).toBeDisabled()
    await piece(1).dragTo(slot(1))
    await expect(slot(1)).toHaveClass(/slot--placed/)
    await piece(2).press('Enter')
    await slot(2).press('Enter')
    await expect(slot(2)).toHaveClass(/slot--placed/)
    for (let i = 3; i < size * size; i++) {
      await expect(result).toHaveCount(0)
      await piece(i).click()
      await slot(i).click()
    }
    await expect(page.locator('.puzzle-play__picture')).toBeVisible()
    await page.locator('.puzzle-play__again').click()
    await expect(piece(0)).toBeEnabled()
    await expect(page.locator('.puzzle-board__slot--placed')).toHaveCount(0)
  })
}


test('Пазл на планшете — крупное поле и детали без горизонтальной прокрутки', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'Нужен контекст с сенсорным экраном')
  await page.setViewportSize({ width: 768, height: 1024 })
  const { piece, slot } = await openPuzzle(page, 4)
  const board = page.locator('.puzzle-board__board')
  const tray = page.locator('.puzzle-board__tray')
  const bounds = await board.boundingBox()
  const trayBounds = await tray.boundingBox()
  const tile = await piece(0).boundingBox()
  const cutout = await piece(0).locator('.puzzle-board__cutout').boundingBox()
  expect(bounds?.width).toBeGreaterThanOrEqual(360)
  expect(trayBounds!.x).toBeGreaterThan(bounds!.x + bounds!.width)
  expect(cutout!.width / tile!.width).toBeCloseTo(1.15)
  expect(await page.locator('.intro-player__content').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await piece(0).tap()
  await slot(0).tap()
  await expect(slot(0)).toHaveClass(/slot--placed/)
})
