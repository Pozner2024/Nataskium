import { expect, test, type Page } from '@playwright/test'
import { CREATED_AT, LIBRARY_GROUPS } from './helpers/fillBlanks'

const MISSING_ROUTE = '/no-such-page'
const ROUTES = ['/', MISSING_ROUTE]
const NARROW_WIDTHS = [320, 375]
const MOBILE_WIDTH = 375
const VIEWPORT_HEIGHT = 800
const PUBLIC_MOBILE_ROUTES = ['/de', '/fr', '/library', '/de/library', '/fr/library', '/nat', '/privacy'] as const
const NON_RU_ROUTES = new Set<string>(['/de', '/fr', '/de/library', '/fr/library'])
const CYRILLIC_RE = /[а-яё]/i

const LIBRARY_LIST = {
  quizzes: [
    {
      number: 12,
      type: 'quiz',
      title: 'European Capitals',
      groupSlug: 'geography',
      questionCount: 4,
      graded: true,
      createdAt: CREATED_AT,
      introTheme: 'nataskium-night',
      thumbnail: {
        type: 'quiz',
        text: 'Capital of France?',
        imageUrl: null,
        options: [{ text: 'Paris' }, { text: 'Lyon' }],
      },
    },
  ],
  page: 1,
  hasNext: false,
}

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

// Координаты панели имеют смысл только после окончания выезда
async function waitForPanel(page: Page) {
  await page.locator('.app-header__menu').evaluate(async (panel) => {
    // Без чтения стиля браузер ещё не начал анимацию и getAnimations() пуст
    void getComputedStyle(panel).transform
    await Promise.all(panel.getAnimations().map(animation => animation.finished))
  })
}

function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

async function mockLibraryApi(page: Page) {
  await page.route((url) => url.pathname === '/api/library/groups', (route) => route.fulfill({ json: LIBRARY_GROUPS }))
  await page.route((url) => url.pathname === '/api/library', (route) => route.fulfill({ json: LIBRARY_LIST }))
}

test.describe('Нет горизонтальной прокрутки', () => {
  for (const width of NARROW_WIDTHS) {
    for (const route of ROUTES) {
      test(`${route} на ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: VIEWPORT_HEIGHT })
        await page.goto(route)
        await waitForHydration(page)

        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      })
    }

    test(`открытое меню на ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT })
      await page.goto('/')
      await waitForHydration(page)

      await page.locator('.app-header__burger').click()
      await expect(page.locator('.app-header__login')).toBeVisible()
      await waitForPanel(page)

      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      const box = await page.locator('.app-header__login').boundingBox()
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    })
  }
})

test.describe('Адаптивность 375px, i18n и гидрация публичных страниц', () => {
  for (const route of PUBLIC_MOBILE_ROUTES) {
    test(`${route} на ${MOBILE_WIDTH} px без переполнения, hydration-предупреждений и русских aria-label`, async ({ page }) => {
      const hydrationWarnings: string[] = []
      page.on('console', (msg) => {
        const text = msg.text()
        if (/hydration/i.test(text) && (msg.type() === 'warning' || msg.type() === 'error')) {
          hydrationWarnings.push(text)
        }
      })

      await mockLibraryApi(page)
      await page.setViewportSize({ width: MOBILE_WIDTH, height: VIEWPORT_HEIGHT })
      await page.goto(route)
      await waitForHydration(page)
      if (route.includes('/library')) {
        await expect(page.locator('.library-browser__card').first()).toBeVisible()
      }

      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      expect(hydrationWarnings).toEqual([])

      if (NON_RU_ROUTES.has(route)) {
        const russianLabels = await page.evaluate((patternSource) => {
          const pattern = new RegExp(patternSource, 'i')
          return [...document.querySelectorAll('[aria-label]')]
            .map((el) => el.getAttribute('aria-label') ?? '')
            .filter((label) => pattern.test(label))
        }, CYRILLIC_RE.source)
        expect(russianLabels).toEqual([])
      }
    })
  }
})
