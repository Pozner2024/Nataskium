import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { ACTIVITY_ID, CREATED_AT, LIBRARY_GROUPS, SHARE_TOKEN, TEACHER_SESSION, waitForHydration } from './helpers/fillBlanks'

const SIGNED_IN_HINT_KEY = 'nataskium-signed-in'
const OTHER_SESSION = {
  accessToken: 'e2e-other-token',
  teacher: { ...TEACHER_SESSION.teacher, id: '7a1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b' },
}
const TITLE = 'Океаны'
const PAGE_END = 100_000

test.use({ contextOptions: { reducedMotion: 'reduce' } })

// Общий для всех вкладок сервер: session — чья refresh-cookie сейчас в браузере
async function mockServer(context: BrowserContext) {
  const server = { session: TEACHER_SESSION as typeof TEACHER_SESSION | null, validToken: '', savedTitles: [] as string[] }
  await context.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (pathname === '/api/auth/refresh') {
      return server.session ? route.fulfill({ json: server.session }) : route.fulfill({ status: 401, json: { error: 'Unauthorized' } })
    }
    if (pathname === '/api/auth/reset-password') return route.fulfill({ status: 204 })
    if (pathname === '/api/auth/login') return route.fulfill({ json: server.session })
    if (pathname === '/api/library/groups') return route.fulfill({ json: LIBRARY_GROUPS })
    if (pathname === '/api/folders') return route.fulfill({ json: { folders: [] } })
    if (pathname === '/api/quizzes' && request.method() === 'GET') return route.fulfill({ json: { quizzes: [] } })
    if (pathname !== '/api/quizzes') return route.fulfill({ status: 404, json: { error: 'Not found' } })

    if (request.headers().authorization !== `Bearer ${server.validToken}`) return route.fulfill({ status: 401, json: { error: 'Unauthorized' } })
    const body = request.postDataJSON() as { title: string; questions: { options: object[] }[] }
    server.savedTitles.push(body.title)
    const questions = body.questions.map((question) => ({
      ...question,
      imageUrl: null,
      options: question.options.map((option) => ({ ...option, imageUrl: null })),
    }))
    return route.fulfill({
      status: 201,
      json: { quiz: { ...body, questions, id: ACTIVITY_ID, shareToken: SHARE_TOKEN, joinCode: '5678', createdAt: CREATED_AT, updatedAt: CREATED_AT } },
    })
  })
  return server
}

// Учитель написал викторину, а сервер при сохранении отказал в продлении сессии
async function loseSession(page: Page) {
  const server = await mockServer(page.context())
  await page.goto('/')
  await page.evaluate((key) => localStorage.setItem(key, '1'), SIGNED_IN_HINT_KEY)
  await page.goto('/teacher/create')
  await waitForHydration(page)
  await page.getByRole('button', { name: /^Викторина/ }).click()
  await expect(page).toHaveURL(/\/teacher\/quiz\/new$/)
  await waitForHydration(page)
  await page.locator('#quiz-title').fill(TITLE)
  await page.locator('.question-card__text').first().fill('Самый большой океан?')
  const options = page.locator('.question-card__option-text')
  for (const [index, name] of ['Тихий', 'Индийский', 'Атлантический', 'Северный'].entries()) await options.nth(index).fill(name)

  server.session = null
  await saveButton(page).click()
  await expect(notice(page)).toBeVisible()
  await expect(notice(page)).toBeInViewport()
  await expect(page.locator('#quiz-title')).toHaveValue(TITLE)
  return server
}

const notice = (page: Page) => page.getByRole('alert').filter({ hasText: 'Сессия закончилась' })
const saveButton = (page: Page) => page.getByRole('button', { name: 'Сохранить', exact: true })

async function openSignIn(page: Page): Promise<Page> {
  const opened = page.waitForEvent('popup')
  await notice(page).getByRole('link', { name: 'Войти в новой вкладке' }).click()
  const signIn = await opened
  await expect(signIn).toHaveURL(/\/auth\/login$/)
  await waitForHydration(signIn)
  return signIn
}

async function signInWithPassword(signIn: Page): Promise<void> {
  await signIn.locator('input[type="email"]').fill('qa-anna@example.test')
  await signIn.locator('input[type="password"]').fill('qa-password')
  await signIn.locator('.auth-card__submit').click()
  await expect(signIn).toHaveURL(/\/teacher$/)
}

test.describe('Сессия закончилась, пока учитель пишет задание', () => {
  test('вход паролем в новой вкладке: черновик цел и сохраняется', async ({ page }) => {
    const server = await loseSession(page)
    const signIn = await openSignIn(page)
    await page.locator('#quiz-title').fill('Океаны Земли')
    server.session = { ...TEACHER_SESSION, accessToken: 'e2e-new-token' }
    server.validToken = 'e2e-new-token'
    await signInWithPassword(signIn)

    await expect(notice(page)).toHaveCount(0)
    await saveButton(page).click()
    await expect(page).toHaveURL(new RegExp(`/teacher/quiz/${ACTIVITY_ID}$`))
    await expect(page.locator('#quiz-title')).toHaveValue('Океаны Земли')
    expect(server.savedTitles).toEqual(['Океаны Земли'])
  })

  test('вход через Google в новой вкладке: черновик цел', async ({ page }) => {
    const server = await loseSession(page)
    const signIn = await openSignIn(page)
    server.session = { ...TEACHER_SESSION, accessToken: 'e2e-new-token' }
    await signIn.goto('/auth/callback')
    await expect(signIn).toHaveURL(/\/teacher$/)

    await expect(notice(page)).toHaveCount(0)
    await expect(page.locator('#quiz-title')).toHaveValue(TITLE)
  })

  test('забытый пароль сменили по ссылке из письма и вошли с новым: черновик цел и сохраняется', async ({ page }) => {
    const server = await loseSession(page)
    const signIn = await openSignIn(page)
    await signIn.goto(`/auth/reset-password#token=${'a'.repeat(43)}`)
    await waitForHydration(signIn)
    await signIn.locator('input[type="password"]').fill('qa-new-password')
    await signIn.locator('.auth-card__submit').click()
    await expect(signIn.locator('input[type="password"]')).toHaveCount(0)
    await expect(notice(page)).toBeVisible()
    await expect(page.locator('#quiz-title')).toHaveValue(TITLE)

    await signIn.goto('/auth/login')
    await waitForHydration(signIn)
    server.session = { ...TEACHER_SESSION, accessToken: 'e2e-new-token' }
    server.validToken = 'e2e-new-token'
    await signInWithPassword(signIn)
    await expect(notice(page)).toHaveCount(0)
    await saveButton(page).click()
    await expect.poll(() => server.savedTitles).toEqual([TITLE])
  })

  test('вошёл другой учитель: черновик стёрт, редактор закрыт', async ({ page }) => {
    const server = await loseSession(page)
    const signIn = await openSignIn(page)
    server.session = OTHER_SESSION
    await signInWithPassword(signIn)

    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('#quiz-title')).toHaveCount(0)
    await page.goto('/teacher/quiz/new')
    await expect(page.locator('#quiz-title')).toHaveValue('')
  })

  test('учитель уходит из редактора без входа: один вопрос об уходе, затем главная', async ({ page }) => {
    // Вкладки кабинета видны только на узком экране
    await page.setViewportSize({ width: 375, height: 667 })
    await loseSession(page)
    await page.locator('.teacher-tabs a[href="/teacher/settings"]').click()
    const dialog = page.getByRole('dialog', { name: 'Есть несохранённые изменения' })
    await expect(dialog).toBeVisible()
    await dialog.locator('.app-confirm-dialog__confirm').click()

    await expect(page).toHaveURL(/:\d+\/$/)
    await expect(dialog).toHaveCount(0)
  })

  test('«Назад» без входа: один вопрос, затем главная; адрес и страница совпадают', async ({ page }) => {
    await loseSession(page)
    await page.goBack()
    const dialog = page.getByRole('dialog', { name: 'Есть несохранённые изменения' })
    await expect(dialog).toBeVisible()
    await dialog.locator('.app-confirm-dialog__confirm').click()

    await expect(page).toHaveURL(/:\d+\/$/)
    await expect(page.locator('#quiz-title')).toHaveCount(0)
    await expect(page.locator('.teacher-layout')).toHaveCount(0)
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await expect(page).toHaveURL(/:\d+\/$/)
  })

  for (const [width, height] of [[375, 667], [667, 375]] as const) {
    test(`${width}×${height}: сообщение не закрывает поле в фокусе`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await loseSession(page)
      const fields = [page.locator('#quiz-title'), page.locator('.question-card__text').first(), page.locator('.question-card__option-text').last()]
      for (const field of fields) {
        for (const edge of ['start', 'end'] as const) {
          // Худший случай: поле спрятано за краем экрана, и к нему прокручивает сам фокус
          await saveButton(page).focus()
          await page.evaluate((top) => window.scrollTo(0, top), edge === 'start' ? 0 : PAGE_END)
          await field.focus()
          await expect.poll(() => field.evaluate((element) => {
            const box = element.getBoundingClientRect()
            const visible = (y: number) => element.contains(document.elementFromPoint(box.left + box.width / 3, y))
            return visible(box.top + 3) && visible(box.bottom - 3)
          })).toBe(true)
        }
      }
    })
  }
})
