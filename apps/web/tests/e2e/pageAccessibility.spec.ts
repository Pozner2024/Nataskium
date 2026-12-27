import { expect, test, type Page } from '@playwright/test'

const SIGNED_IN_HINT_KEY = 'nataskium-signed-in'
const SESSION = {
  accessToken: 'e2e-access-token',
  teacher: { id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
}
// Страницы без серверной отрисовки: язык в исходном HTML ставит сервер по адресу
const LANGUAGES = [
  ['/auth/login', 'ru'],
  ['/en/library', 'en'],
  ['/de/teacher', 'de'],
  ['/fr/play/abcdefghijklmnopqrstuv', 'fr'],
  ['/en/faq', 'en'],
]
const PHONE = { width: 375, height: 812 }
const LOW_SCREEN = { width: 640, height: 360 }
const TAB_STEPS = 25
const DRAWER_WIDTH_PX = 304
const MIN_TARGET_PX = 24

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

async function openCabinet(page: Page) {
  await page.addInitScript((key) => localStorage.setItem(key, '1'), SIGNED_IN_HINT_KEY)
  await page.route('**/api/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ json: SESSION }))
  await page.goto('/teacher')
  await waitForHydration(page)
}

for (const [path, lang] of LANGUAGES) {
  test(`${path}: язык страницы указан уже в исходном HTML`, async ({ request }) => {
    const html = await (await request.get(path!)).text()
    const tag = /<html[^>]*>/.exec(html)?.[0] ?? ''
    expect(tag.match(/\blang="[^"]*"/g)).toEqual([`lang="${lang}"`])
  })
}

test('шторка «Разделы»: фокус внутри, Esc закрывает и возвращает фокус на кнопку', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openCabinet(page)
  const opener = page.locator('.teacher-tabs [aria-haspopup="dialog"]')
  await opener.focus()
  await page.keyboard.press('Enter')
  const drawer = page.locator('.teacher-layout__drawer')
  await expect(drawer).toBeVisible()

  // Страница за модальным окном inert: Tab не выводит фокус на неё
  for (let step = 0; step < TAB_STEPS; step++) {
    await page.keyboard.press('Tab')
    const isBehind = await page.evaluate(() => {
      const active = document.activeElement
      return active !== null && active !== document.body && active.closest('.teacher-layout__drawer') === null
    })
    expect(isBehind).toBe(false)
  }

  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(opener).toBeFocused()

  await opener.click()
  await expect(drawer).toBeVisible()
  await page.mouse.click(DRAWER_WIDTH_PX + 20, PHONE.height / 2)
  await expect(drawer).toBeHidden()
})

test('Shift+Tab: элемент в фокусе не прячется под липкой шапкой', async ({ page }) => {
  await page.setViewportSize(LOW_SCREEN)
  await page.goto('/')
  await waitForHydration(page)
  await page.locator('.app-footer a').first().focus()

  for (let step = 0; step < TAB_STEPS; step++) {
    await page.keyboard.press('Shift+Tab')
    const hidden = await page.evaluate(() => {
      const active = document.activeElement
      const header = document.querySelector('.app-header')
      if (!active || !header || header.contains(active)) return null
      return active.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom ? active.outerHTML.slice(0, 200) : null
    })
    expect(hidden).toBeNull()
  }
})

for (const from of ['.app-header__menu', '.app-footer']) {
  test(`«Как начать» из ${from}: заголовок встаёт сразу под липкой шапкой`, async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto('/')
    await waitForHydration(page)
    if (from === '.app-header__menu') await page.locator('.app-header__burger').click()
    await page.locator(from).locator('a[href$="#how-to-start-title"]').click()

    const gapUnderHeader = () => page.evaluate(() => {
      const header = document.querySelector('.app-header')!.getBoundingClientRect()
      return document.querySelector('#how-to-start-title')!.getBoundingClientRect().top - header.bottom
    })
    await expect.poll(gapUnderHeader).toBeLessThan(PHONE.height / 4)
    await expect.poll(gapUnderHeader).toBeGreaterThanOrEqual(0)
  })
}

test('«Мои задания»: подвал не прыгает, пока грузится список', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openCabinet(page)
  const footerTop = await page.locator('.app-footer').evaluate((footer) => footer.getBoundingClientRect().top)
  expect(footerTop).toBeGreaterThanOrEqual(800)
})

test('поле «Код» в шапке не ниже 24px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await waitForHydration(page)
  const box = await page.locator('.join-code-bar--inline .join-code-bar__input').first().boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(MIN_TARGET_PX)
})
