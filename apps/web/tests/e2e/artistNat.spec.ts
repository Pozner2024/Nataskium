import { expect, test, type Page } from '@playwright/test'

const ARTIST_BUTTON = /^Нат-художник/
const CREATIVE_SUBJECT = 'Творческие и прикладные науки'
const EXACT_SUBJECT = 'Точные науки'
const ALL_SUBJECTS = 'Все предметы'
const SAMPLE_TITLE = 'Цвет и композиция'
const MOBILE_WIDTH = 375

const groups = [
  { slug: 'exact', names: { ru: EXACT_SUBJECT, en: 'Mathematics & Sciences', de: 'Mathematik und exakte Wissenschaften', fr: 'Mathématiques et sciences exactes' } },
  { slug: 'creative', names: { ru: CREATIVE_SUBJECT, en: 'Creative & Applied Sciences', de: 'Kreative und angewandte Fächer', fr: 'Sciences créatives et appliquées' } },
]
const example = {
  number: 42,
  type: 'truefalse',
  title: SAMPLE_TITLE,
  groupSlug: 'creative',
  questionCount: 2,
  graded: false,
  createdAt: '2026-11-15T10:00:00.000Z',
  introTheme: 'nataskium-day',
  thumbnail: { type: 'truefalse', statement: 'Оранжевый — тёплый цвет.' },
}

async function mockPublicApi(page: Page) {
  await page.route((url) => url.pathname === '/api' || url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/library/groups') return route.fulfill({ json: { groups } })
    if (url.pathname === '/api/library') {
      const quizzes = url.searchParams.get('group') === 'creative' ? [example] : []
      return route.fulfill({ json: { quizzes, page: 1, hasNext: false, nextCursor: null } })
    }
    return route.abort()
  })
}

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

test.describe('Нат-художник', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    await mockPublicApi(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: MOBILE_WIDTH, height: page.viewportSize()!.height })
    }
  })

  test('появляется только при выборе творческого раздела библиотеки', async ({ page }) => {
    await page.goto('/library')
    await waitForHydration(page)

    const nat = page.locator('.library-page__nat')
    const subjects = page.getByRole('group', { name: 'Разделы библиотеки' })
    const creative = subjects.getByRole('button', { name: CREATIVE_SUBJECT, exact: true })
    await expect(nat.getByRole('button', { name: /^Нат-выпускник с учебными предметами/ })).toBeVisible()

    await creative.click()
    await expect(creative).toHaveAttribute('aria-pressed', 'true')
    await expect(nat.getByRole('button', { name: ARTIST_BUTTON })).toBeInViewport()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.getByRole('link', { name: SAMPLE_TITLE })).toBeVisible()
    await expect(page).toHaveURL(/\/library$/)

    await subjects.getByRole('button', { name: EXACT_SUBJECT, exact: true }).click()
    await expect(nat.getByRole('button', { name: /^Нат-атом/ })).toBeVisible()
    await expect(nat.getByRole('button', { name: ARTIST_BUTTON })).toHaveCount(0)

    await subjects.getByRole('button', { name: ALL_SUBJECTS, exact: true }).click()
    await expect(nat.getByRole('button', { name: /^Нат-выпускник с учебными предметами/ })).toBeVisible()
  })

  test('в галерее Нат-художник окунает кисть по клавиатуре', async ({ page }) => {
    await page.goto('/nat')
    await waitForHydration(page)

    const card = page.locator('.nat-preview-page__card').filter({
      has: page.getByRole('heading', { name: 'Нат-художник', exact: true }),
    })
    await expect(card).toHaveCount(1)
    const artist = card.getByRole('button', { name: ARTIST_BUTTON })
    await expect(artist).toBeEnabled()
    // Появление сцены на экране сбрасывает её в начало: нажатие до этого момента теряется
    await artist.scrollIntoViewIfNeeded()
    await expect(async () => {
      await artist.press('Enter')
      await expect(artist.locator('.nat-painter__scene')).toHaveAttribute('data-phase', 'dip', { timeout: 200 })
    }).toPass()
    await expect(page.getByRole('heading', { name: 'Музыка', exact: true })).toBeVisible()
  })
})
