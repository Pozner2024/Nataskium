import { expect, test, type Page } from '@playwright/test'

const SIGNED_IN_HINT_KEY = 'nataskium-signed-in'
const SESSION = {
  accessToken: 'e2e-access-token',
  teacher: {
    id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
    email: 'qa-anna@example.test',
    displayName: 'Анна',
    hasPassword: true,
    hasGoogle: false,
  },
}

const NUMBER = 12
const TITLE = 'Столицы Европы'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const QUIZ_PATH = /\/library\/quiz\/12-/
const COPY_ID = '0b6a9c1e-7f3d-4a52-9e1b-3c5d7f9a1b2c'
const TAKE_DELAY_MS = 300
const NARROW_WIDTH = 360
const VIEWPORT_HEIGHT = 800
const CREATED_AT = '2026-11-15T10:00:00.000Z'

const GROUPS = {
  groups: [
    { slug: 'geography', names: { ru: 'География', en: 'Geography', de: 'Geografie', fr: 'Géographie' } },
    { slug: 'other', names: { ru: 'Другое', en: 'Other', de: 'Sonstiges', fr: 'Autre' } },
  ],
}

const SUMMARY = {
  number: NUMBER,
  type: 'quiz',
  title: TITLE,
  groupSlug: 'geography',
  questionCount: 2,
  graded: true,
  createdAt: CREATED_AT,
  introTheme: 'nataskium-night',
  thumbnail: null,
}

// Ответ игры без shareToken и без правильных ответов: ровно то, что отдаёт /api/library/play/<номер>
const PLAY = {
  type: 'quiz',
  quiz: {
    title: TITLE,
    showAnswers: false,
    timer: { mode: 'none' },
    version: 'v1',
    introTheme: 'nataskium-night',
    questions: [
      { text: 'Столица Франции?', imageUrl: null, selectCount: 1, options: [{ text: 'Париж', imageUrl: null }, { text: 'Лион', imageUrl: null }] },
    ],
  },
}

type MockOptions = {
  playStatus?: number
  list?: (params: URLSearchParams) => { json: unknown; status?: number }
}

async function waitForHydration(page: Page) {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

// API подменён: проверяется поведение сайта, а не сервер. Все чтения библиотеки — одним обработчиком по адресу
async function mockLibrary(page: Page, { playStatus = 200, list }: MockOptions = {}) {
  const playRequests: string[] = []
  await page.route((url) => url.pathname.startsWith('/api/library'), async (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    if (pathname === '/api/library/groups') return route.fulfill({ json: GROUPS })
    if (pathname === '/api/library') {
      return route.fulfill(list?.(searchParams) ?? { json: { quizzes: [SUMMARY], page: 1, hasNext: false } })
    }
    if (pathname.startsWith('/api/library/play/')) {
      playRequests.push(pathname)
      if (playStatus !== 200) return route.fulfill({ status: playStatus, json: { error: 'Quiz not found' } })
      return route.fulfill({ json: PLAY })
    }
    return route.fallback()
  })
  return playRequests
}

async function signInOnReload(page: Page) {
  await page.addInitScript((key) => {
    if (window.top === window) localStorage.setItem(key, '1')
  }, SIGNED_IN_HINT_KEY)
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ json: SESSION }))
}

// POST /take считает вызовы; ответ по умолчанию — успех с небольшой задержкой, чтобы второй клик успел прийти
async function mockTake(page: Page, respond: (count: number) => { status: number; json: unknown }) {
  const calls = { count: 0, authorization: [] as (string | undefined)[] }
  await page.route(`**/api/library/${NUMBER}/take`, async (route) => {
    calls.count += 1
    calls.authorization.push(route.request().headers()['authorization'])
    await new Promise((resolve) => setTimeout(resolve, TAKE_DELAY_MS))
    return route.fulfill(respond(calls.count))
  })
  return calls
}

async function openGroup(page: Page) {
  await page.goto('/library/geography')
  await waitForHydration(page)
  await expect(page.getByRole('link', { name: TITLE })).toBeVisible()
}

function takeButton(page: Page) {
  return page.locator('.library-browser__card .take-library-quiz-button__compact')
}

test('библиотека: следующий набор карточек использует курсор и текущий поиск', async ({ page }) => {
  const search = 'Столицы'
  const cursor = 'v1~2026-11-15T10:00:00.000000Z~12'
  const next = { ...SUMMARY, number: 7, title: 'Столицы Азии' }
  const requests: Record<string, string>[] = []
  await mockLibrary(page, {
    list(params) {
      requests.push(Object.fromEntries(params))
      if (params.get('cursor') === cursor) {
        return { json: { quizzes: [SUMMARY, next], page: 1, hasNext: false, nextCursor: null } }
      }
      const nextCursor = params.get('q') === search ? cursor : null
      return { json: { quizzes: [SUMMARY], page: 1, hasNext: nextCursor !== null, nextCursor } }
    },
  })

  await openGroup(page)
  await page.getByRole('searchbox').fill(search)
  await page.getByRole('searchbox').press('Enter')
  const more = page.getByRole('button', { name: 'Показать ещё' })
  await more.click()

  const links = page.locator('.library-browser__title a')
  await expect(links).toHaveText([TITLE, next.title])
  await expect(more).toHaveCount(0)
  expect(requests).toEqual([
    { group: 'geography', page: '1' },
    { group: 'geography', page: '1', q: search },
    { group: 'geography', cursor, q: search },
  ])
})

test.describe('библиотека: игра', () => {
  test('клик по плитке открывает игру: интро с «Начать», запрос на /api/library/play/<номер>', async ({ page }) => {
    const playRequests = await mockLibrary(page)
    const bodies: string[] = []
    page.on('response', async (response) => {
      if (new URL(response.url()).pathname.startsWith('/api/library/play/')) bodies.push(await response.text())
    })

    await openGroup(page)
    await page.getByRole('link', { name: TITLE }).click()

    await expect(page).toHaveURL(QUIZ_PATH)
    await expect(page.locator('.intro-player')).toBeVisible()
    await expect(page.locator('.intro-player__start-button')).toHaveText('Начать')
    expect(playRequests).toContain(`/api/library/play/${NUMBER}`)
    for (const body of bodies) expect(body).not.toContain(SHARE_TOKEN)
  })

  test('404 от API: «не найдено» вместо проигрывателя', async ({ page }) => {
    await mockLibrary(page, { playStatus: 404 })

    await page.goto(`/library/quiz/${NUMBER}-stolitsy`)
    await waitForHydration(page)

    await expect(page.locator('.play-page [role="alert"]')).toHaveText('Задание не найдено или удалено')
    await expect(page.locator('.intro-player__start-button')).toHaveCount(0)
  })

  test(`нет горизонтальной прокрутки на ${NARROW_WIDTH} px: карточка с кнопкой и окно входа`, async ({ page }) => {
    await mockLibrary(page)
    await page.setViewportSize({ width: NARROW_WIDTH, height: VIEWPORT_HEIGHT })
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

    await openGroup(page)
    await expect(takeButton(page)).toBeEnabled()
    expect(await overflow()).toBeLessThanOrEqual(0)

    await takeButton(page).click()
    await expect(page.locator('.app-dialog')).toBeVisible()
    expect(await overflow()).toBeLessThanOrEqual(0)
  })
})

test.describe('библиотека: «Взять себе» на карточке', () => {
  test('гость: окно входа, «Войти» ведёт на /auth/login?next= на этот же раздел', async ({ page }) => {
    await mockLibrary(page)
    let takeCalls = 0
    await page.route('**/api/library/*/take', (route) => {
      takeCalls += 1
      return route.fulfill({ status: 401, json: { error: 'Unauthorized' } })
    })
    await openGroup(page)
    const groupUrl = new URL(page.url())

    await takeButton(page).click()

    const dialog = page.locator('.app-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading')).toHaveText('Войдите, чтобы добавить задание')
    await expect(page).toHaveURL(groupUrl.href)
    expect(takeCalls).toBe(0)
    await expect(dialog.getByRole('link', { name: 'Зарегистрироваться' })).toHaveAttribute('href', '/auth/register')

    await dialog.getByRole('link', { name: 'Войти' }).click()

    await expect(page).toHaveURL(/\/auth\/login\?next=/)
    expect(new URL(page.url()).searchParams.get('next')).toBe(groupUrl.pathname)
  })

  test('окно закрывается кнопкой «Закрыть» и клавишей Esc', async ({ page }) => {
    await mockLibrary(page)
    await openGroup(page)
    const isLocked = () => page.evaluate(() => document.documentElement.classList.contains('is-scroll-locked'))

    await takeButton(page).click()
    await expect(page.locator('.app-dialog')).toBeVisible()
    expect(await isLocked()).toBe(true)

    await page.locator('.app-dialog').getByRole('button', { name: 'Закрыть' }).click()
    await expect(page.locator('.app-dialog')).toBeHidden()
    expect(await isLocked()).toBe(false)

    await takeButton(page).click()
    await expect(page.locator('.app-dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.app-dialog')).toBeHidden()
    expect(await isLocked()).toBe(false)
  })

  test('вошедший: два быстрых клика дают один POST с токеном и переход в редактор копии', async ({ page }) => {
    await signInOnReload(page)
    await mockLibrary(page)
    await page.route('**/api/quizzes/**', (route) => route.fulfill({ status: 404, json: { error: 'Not found' } }))
    const calls = await mockTake(page, () => ({ status: 201, json: { quizId: COPY_ID, type: 'quiz' } }))
    await openGroup(page)
    await expect(takeButton(page)).toBeEnabled()

    await takeButton(page).dblclick()

    await expect(page).toHaveURL(new RegExp(`/teacher/quiz/${COPY_ID}$`))
    expect(calls.count).toBe(1)
    expect(calls.authorization).toEqual([`Bearer ${SESSION.accessToken}`])
  })

  test('вошедший, 409: в карточке сообщение про лимит и ссылка в «Мои задания», остаёмся в разделе', async ({ page }) => {
    await signInOnReload(page)
    await mockLibrary(page)
    await mockTake(page, () => ({ status: 409, json: { error: 'Quiz limit reached' } }))
    await openGroup(page)
    await expect(takeButton(page)).toBeEnabled()

    await takeButton(page).click()

    const alert = page.locator('.library-browser__card [role="alert"]')
    await expect(alert).toContainText('Достигнут лимит: не больше')
    await expect(alert.getByRole('link', { name: 'Перейти в «Мои задания»' })).toHaveAttribute('href', '/teacher')
    await expect(page).toHaveURL(/\/library\/geography$/)
    await expect(takeButton(page)).toBeEnabled()
  })

  test('вошедший, 503: в карточке сообщение про хранилище, повторное нажатие работает', async ({ page }) => {
    await signInOnReload(page)
    await mockLibrary(page)
    await page.route('**/api/quizzes/**', (route) => route.fulfill({ status: 404, json: { error: 'Not found' } }))
    const calls = await mockTake(page, (count) =>
      count === 1 ? { status: 503, json: { error: 'Storage unavailable' } } : { status: 201, json: { quizId: COPY_ID, type: 'quiz' } },
    )
    await openGroup(page)
    await expect(takeButton(page)).toBeEnabled()

    await takeButton(page).click()

    await expect(page.locator('.library-browser__card [role="alert"]')).toContainText('Не получилось скопировать картинки')

    await takeButton(page).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/quiz/${COPY_ID}$`))
    expect(calls.count).toBe(2)
  })
})
