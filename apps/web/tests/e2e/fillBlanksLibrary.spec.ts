import { expect, test, type Page } from '@playwright/test'
import {
  ALT_SHARE_TOKEN,
  CHORES_STORY,
  COPY_ID,
  CREATED_AT,
  LIBRARY_GROUPS,
  LIBRARY_NUMBER,
  SHARE_TOKEN,
  TEACHER_SESSION,
  VERSION_V1,
  blankSlot,
  buildPlayPayload,
  buildTeacherPayload,
  setEditorContent,
  signInOnReload,
  startIntro,
  tapPlaceWord,
  visibleCheckButton,
  waitForHydration,
} from './helpers/fillBlanks'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const TAKE_DELAY_MS = 250

const LIBRARY_SUMMARY = {
  number: LIBRARY_NUMBER,
  type: 'fillblanks' as const,
  title: CHORES_STORY.title,
  groupSlug: 'english',
  questionCount: CHORES_STORY.blanks.length,
  graded: true,
  createdAt: CREATED_AT,
  introTheme: 'nataskium-day' as const,
  thumbnail: {
    type: 'fillblanks' as const,
    segments: [CHORES_STORY.segments[0] ?? '', CHORES_STORY.segments[1] ?? ''],
    blankCount: CHORES_STORY.blanks.length,
  },
}

type LibraryMockOptions = {
  quizzes?: (typeof LIBRARY_SUMMARY)[]
  playStatus?: number
  takeRespond?: (count: number) => { status: number; json: unknown }
}

type LibraryMockCalls = {
  listQueries: string[]
  playGets: string[]
  playFinishes: string[]
  takeCount: number
  takeAuthHeaders: (string | undefined)[]
  playResponseBodies: string[]
}

async function setupLibraryMocks(page: Page, options: LibraryMockOptions = {}): Promise<LibraryMockCalls> {
  const calls: LibraryMockCalls = {
    listQueries: [],
    playGets: [],
    playFinishes: [],
    takeCount: 0,
    takeAuthHeaders: [],
    playResponseBodies: [],
  }

  await page.route((url) => url.pathname.startsWith('/api/library'), async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const { pathname } = url

    if (pathname === '/api/library/groups') {
      return route.fulfill({ json: LIBRARY_GROUPS })
    }
    if (pathname === '/api/library') {
      calls.listQueries.push(url.search)
      const list = options.quizzes ?? [LIBRARY_SUMMARY]
      return route.fulfill({ json: { quizzes: list, page: 1, hasNext: false } })
    }
    if (pathname === `/api/library/play/${LIBRARY_NUMBER}` && request.method() === 'GET') {
      calls.playGets.push(pathname)
      if ((options.playStatus ?? 200) >= 400) {
        return route.fulfill({ status: options.playStatus, json: { error: 'Not found' } })
      }
      const payload = buildPlayPayload({
        title: CHORES_STORY.title,
        showAnswers: true,
        version: VERSION_V1,
        introTheme: 'nataskium-day',
        segments: CHORES_STORY.segments,
        words: CHORES_STORY.words,
      })
      calls.playResponseBodies.push(JSON.stringify(payload))
      return route.fulfill({ json: payload })
    }
    if (pathname === `/api/library/play/${LIBRARY_NUMBER}/fill-blanks/finish` && request.method() === 'POST') {
      calls.playFinishes.push(pathname)
      return route.fulfill({
        json: {
          result: {
            percent: 100,
            grade: '5',
            correctCount: CHORES_STORY.blanks.length,
            partialCount: 0,
            totalCount: CHORES_STORY.blanks.length,
          },
          review: {
            blanks: CHORES_STORY.blanks,
            results: CHORES_STORY.blanks.map(() => true),
          },
        },
      })
    }
    if (pathname === `/api/library/${LIBRARY_NUMBER}/take` && request.method() === 'POST') {
      calls.takeCount += 1
      calls.takeAuthHeaders.push(request.headers()['authorization'])
      await new Promise((resolve) => setTimeout(resolve, TAKE_DELAY_MS))
      const reply = options.takeRespond
        ? options.takeRespond(calls.takeCount)
        : { status: 201, json: { quizId: COPY_ID, type: 'fillblanks' } }
      return route.fulfill(reply)
    }

    return route.fallback()
  })

  return calls
}

function compactTakeButton(page: Page) {
  return page.locator('.library-browser__card .take-library-quiz-button__compact').first()
}

test.describe('F5 каталог, библиотека и «Взять себе» — Tier 1', () => {
  test('T1-F5-01: страница типа /games/fill-blanks показывает заголовок, CTA создания и примеры', async ({ page }) => {
    const calls = await setupLibraryMocks(page)

    await page.goto('/games/fill-blanks')
    await waitForHydration(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Заполнение пропусков/i)
    await expect(page.locator('.game-type-page__create')).toHaveAttribute('href', '/teacher/fill-blanks/new')
    await expect(page.getByRole('link', { name: CHORES_STORY.title })).toBeVisible()
    expect(calls.listQueries.some((q) => q.includes('type=fillblanks'))).toBe(true)
  })

  test('T1-F5-02: страница раздела библиотеки выводит карточку fillblanks с безопасной миниатюрой без ответов', async ({ page }) => {
    await setupLibraryMocks(page)

    await page.goto('/library/english')
    await waitForHydration(page)

    const card = page.locator('.library-browser__card').first()
    await expect(card).toBeVisible()
    await expect(card).toContainText(CHORES_STORY.title)
    await expect(card).toContainText(/Заполнение пропусков/i)
    await expect(card).toContainText(/7/)

    const cardText = await card.innerText()
    for (const answer of CHORES_STORY.blanks) {
      expect(cardText).not.toContain(answer)
    }
  })

  test('T1-F5-03: прохождение fillblanks из библиотеки по /library/quiz/:number-:slug без утечки shareToken', async ({ page }) => {
    const calls = await setupLibraryMocks(page)

    await page.goto('/library/english')
    await waitForHydration(page)
    await page.getByRole('link', { name: CHORES_STORY.title }).click()

    await expect(page).toHaveURL(new RegExp(`/library/quiz/${LIBRARY_NUMBER}-`))
    await startIntro(page)

    for (let i = 0; i < CHORES_STORY.blanks.length; i += 1) {
      await tapPlaceWord(page, CHORES_STORY.blanks[i] ?? '', i)
    }
    await visibleCheckButton(page).click()

    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.playGets).toEqual([`/api/library/play/${LIBRARY_NUMBER}`])
    expect(calls.playFinishes).toEqual([`/api/library/play/${LIBRARY_NUMBER}/fill-blanks/finish`])
    for (const body of calls.playResponseBodies) {
      expect(body).not.toContain(SHARE_TOKEN)
      expect(body).not.toContain('"blanks"')
    }
  })

  test('T1-F5-04: авторизованный учитель нажимает «Взять себе» на карточке библиотеки → редактор копии', async ({ page }) => {
    await signInOnReload(page)
    const calls = await setupLibraryMocks(page)
    await page.route(`**/api/fill-blanks/${COPY_ID}`, (route) =>
      route.fulfill({ json: buildTeacherPayload({ id: COPY_ID, title: CHORES_STORY.title }) }),
    )

    await page.goto('/library/english')
    await waitForHydration(page)
    await expect(compactTakeButton(page)).toBeEnabled()
    await compactTakeButton(page).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${COPY_ID}$`))
    expect(calls.takeCount).toBe(1)
    expect(calls.takeAuthHeaders).toEqual([`Bearer ${TEACHER_SESSION.accessToken}`])
  })

  test('T1-F5-05: авторизованный учитель нажимает «Взять себе» на примере со страницы /games/fill-blanks', async ({ page }) => {
    await signInOnReload(page)
    const calls = await setupLibraryMocks(page)
    await page.route(`**/api/fill-blanks/${COPY_ID}`, (route) =>
      route.fulfill({ json: buildTeacherPayload({ id: COPY_ID, title: CHORES_STORY.title }) }),
    )

    await page.goto('/games/fill-blanks')
    await waitForHydration(page)
    await expect(compactTakeButton(page)).toBeEnabled()
    await compactTakeButton(page).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${COPY_ID}$`))
    expect(calls.takeCount).toBe(1)
  })

  test('T1-F5-06: главная страница включает карточку «Заполнение пропусков» со ссылкой на /games/fill-blanks', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    await page.locator('.game-types__more').click()
    const link = page.locator('#games').getByRole('link', { name: /Заполнение пропусков/i })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', '/games/fill-blanks')
  })
})

test.describe('F5 библиотека: граничные и ошибочные сценарии — Tier 2', () => {
  test('T2-F5-01: гость нажимает «Взять себе» → диалог входа со ссылкой ?next=, без POST /take', async ({ page }) => {
    const calls = await setupLibraryMocks(page)

    await page.goto('/library/english')
    await waitForHydration(page)
    await expect(compactTakeButton(page)).toBeEnabled()
    await compactTakeButton(page).click()

    const dialog = page.locator('.app-dialog[open]')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading')).toHaveText('Войдите, чтобы добавить задание')
    expect(calls.takeCount).toBe(0)

    await dialog.getByRole('link', { name: 'Войти' }).click()
    await expect(page).toHaveURL(/\/auth\/login\?next=/)
    expect(new URL(page.url()).searchParams.get('next')).toBe('/library/english')
  })

  test('T2-F5-02: двойной клик «Взять себе» отправляет только один POST /take', async ({ page }) => {
    await signInOnReload(page)
    const calls = await setupLibraryMocks(page)
    await page.route(`**/api/fill-blanks/${COPY_ID}`, (route) =>
      route.fulfill({ json: buildTeacherPayload({ id: COPY_ID }) }),
    )

    await page.goto('/library/english')
    await waitForHydration(page)
    await expect(compactTakeButton(page)).toBeEnabled()

    await compactTakeButton(page).dblclick()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${COPY_ID}$`))
    expect(calls.takeCount).toBe(1)
  })

  test('T2-F5-03: 409 при «Взять себе» показывает ошибку лимита и ссылку в /teacher', async ({ page }) => {
    await signInOnReload(page)
    await setupLibraryMocks(page, {
      takeRespond: () => ({ status: 409, json: { error: 'Quiz limit reached' } }),
    })

    await page.goto('/library/english')
    await waitForHydration(page)
    await expect(compactTakeButton(page)).toBeEnabled()
    await compactTakeButton(page).click()

    const alert = page.locator('.library-browser__card [role="alert"]')
    await expect(alert).toContainText('Достигнут лимит: не больше')
    await expect(alert.getByRole('link', { name: 'Перейти в «Мои задания»' })).toHaveAttribute('href', '/teacher')
    await expect(page).toHaveURL(/\/library\/english$/)
  })

  test('T2-F5-04: 503 при «Взять себе» показывает ошибку и позволяет повторить успешно', async ({ page }) => {
    await signInOnReload(page)
    const calls = await setupLibraryMocks(page, {
      takeRespond: (count) =>
        count === 1
          ? { status: 503, json: { error: 'Storage unavailable' } }
          : { status: 201, json: { quizId: COPY_ID, type: 'fillblanks' } },
    })
    await page.route(`**/api/fill-blanks/${COPY_ID}`, (route) =>
      route.fulfill({ json: buildTeacherPayload({ id: COPY_ID }) }),
    )

    await page.goto('/library/english')
    await waitForHydration(page)
    await expect(compactTakeButton(page)).toBeEnabled()

    await compactTakeButton(page).click()
    await expect(page.locator('.library-browser__card [role="alert"]')).toBeVisible()

    await compactTakeButton(page).click()
    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${COPY_ID}$`))
    expect(calls.takeCount).toBe(2)
  })

  test('T2-F5-05: пустой каталог /games/fill-blanks показывает состояние без примеров', async ({ page }) => {
    await setupLibraryMocks(page, { quizzes: [] })

    await page.goto('/games/fill-blanks')
    await waitForHydration(page)

    await expect(page.locator('[role="status"]')).toContainText(/пока нет|no examples/i)
  })

  test('T2-F5-06: устаревший slug в /library/quiz/42-old-wrong-slug исправляется без повторного GET', async ({ page }) => {
    const calls = await setupLibraryMocks(page)

    await page.goto(`/library/quiz/${LIBRARY_NUMBER}-old-wrong-slug`)
    await waitForHydration(page)

    await expect(page).toHaveURL(new RegExp(`/library/quiz/${LIBRARY_NUMBER}-household-chores$`))
    expect(calls.playGets).toHaveLength(1)
  })
})

test.describe('Tier 3 и Tier 4: сквозные сценарии библиотеки и локалей', () => {
  test('T3-04: «Взять себе» → редактирование копии → прохождение обновлённой копии', async ({ page }) => {
    await signInOnReload(page)
    await setupLibraryMocks(page)

    const updatedSegments = ['Morning: ', ' coffee, ', ' toast, ', ' out.']
    const updatedBlanks = ['brew', 'eat', 'step']
    let savedPatch = false

    await page.route('**/api/fill-blanks/**', async (route) => {
      const request = route.request()
      if (request.method() === 'GET') {
        return route.fulfill({
          json: buildTeacherPayload({
            id: COPY_ID,
            shareToken: ALT_SHARE_TOKEN,
            title: 'Copied Chores',
            segments: ['Morning: ', ' coffee and ', ' out.'],
            blanks: ['brew', 'step'],
          }),
        })
      }
      if (request.method() === 'PATCH') {
        savedPatch = true
        return route.fulfill({
          json: buildTeacherPayload({
            id: COPY_ID,
            shareToken: ALT_SHARE_TOKEN,
            title: 'Custom Copy',
            segments: updatedSegments,
            blanks: updatedBlanks,
          }),
        })
      }
      return route.fallback()
    })

    await page.route(`**/api/play/${ALT_SHARE_TOKEN}**`, async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/fill-blanks/finish')) {
        return route.fulfill({
          json: { result: { percent: 100, grade: '5', correctCount: 3, partialCount: 0, totalCount: 3 } },
        })
      }
      return route.fulfill({
        json: buildPlayPayload({
          title: 'Custom Copy',
          segments: updatedSegments,
          words: ['step', 'brew', 'eat'],
        }),
      })
    })

    await page.goto('/library/english')
    await waitForHydration(page)
    await compactTakeButton(page).click()

    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${COPY_ID}$`))
    await setEditorContent(page, 'Custom Copy', 'english', updatedSegments, updatedBlanks)
    await page.getByRole('button', { name: /^Сохранить$/i }).click()
    await expect.poll(() => savedPatch).toBe(true)

    await page.getByRole('link', { name: /Пройти задание|Try it/i }).click()
    await expect(page).toHaveURL(new RegExp(`/play/${ALT_SHARE_TOKEN}$`))
    await startIntro(page)
    await expect(blankSlot(page, 2)).toBeVisible()
  })

  test('T3-09: локали (de в библиотеке без авторедиректа vs fr-FR редирект по ссылке учителя)', async ({ browser }) => {
    const deContext = await browser.newContext({ locale: 'en-US' })
    try {
      const dePage = await deContext.newPage()
      await setupLibraryMocks(dePage)

      await dePage.goto('/de/games/fill-blanks')
      await waitForHydration(dePage)
      await expect(dePage.getByRole('heading', { level: 1 })).toHaveText(/Lückentext/i)
      await dePage.getByRole('link', { name: CHORES_STORY.title }).click()
      await expect(dePage).toHaveURL(new RegExp(`/de/library/quiz/${LIBRARY_NUMBER}-`))
    } finally {
      await deContext.close()
    }

    const frContext = await browser.newContext({ locale: 'fr-FR' })
    try {
      const frPage = await frContext.newPage()
      await frPage.route(`**/api/play/${SHARE_TOKEN}`, (route) =>
        route.fulfill({ json: buildPlayPayload({ title: 'Exercice' }) }),
      )

      await frPage.goto(`/play/${SHARE_TOKEN}`)
      await expect(frPage).toHaveURL(new RegExp(`/fr/play/${SHARE_TOKEN}$`))
      await expect(frPage.locator('.intro-player__type')).toHaveText(/Texte à trous/i)
    } finally {
      await frContext.close()
    }
  })

  test('T4-05: путь через каталог /games/fill-blanks → гость играет → учитель берёт себе, меняет и ученик проходит копию', async ({ page }) => {
    await setupLibraryMocks(page)

    await page.goto('/games/fill-blanks')
    await waitForHydration(page)
    await page.getByRole('link', { name: CHORES_STORY.title }).click()
    await expect(page).toHaveURL(new RegExp(`/library/quiz/${LIBRARY_NUMBER}-`))
    await startIntro(page)
    for (let i = 0; i < CHORES_STORY.blanks.length; i += 1) {
      await tapPlaceWord(page, CHORES_STORY.blanks[i] ?? '', i)
    }
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()

    await signInOnReload(page)
    const customSegments = ['A ', ' B ', ' C.']
    const customBlanks = ['first', 'second']
    await page.route('**/api/fill-blanks/**', async (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({
          json: buildTeacherPayload({
            id: COPY_ID,
            shareToken: ALT_SHARE_TOKEN,
            title: CHORES_STORY.title,
            segments: customSegments,
            blanks: customBlanks,
          }),
        })
      }
      if (route.request().method() === 'PATCH') {
        return route.fulfill({
          json: buildTeacherPayload({
            id: COPY_ID,
            shareToken: ALT_SHARE_TOKEN,
            title: 'Adapted Chores',
            introTheme: 'nataskium-day',
            segments: customSegments,
            blanks: customBlanks,
          }),
        })
      }
      return route.fallback()
    })
    await page.route(`**/api/play/${ALT_SHARE_TOKEN}**`, (route) => {
      if (new URL(route.request().url()).pathname.endsWith('/fill-blanks/finish')) {
        return route.fulfill({
          json: { result: { percent: 100, grade: '5', correctCount: 2, partialCount: 0, totalCount: 2 } },
        })
      }
      return route.fulfill({
        json: buildPlayPayload({
          title: 'Adapted Chores',
          introTheme: 'nataskium-day',
          segments: customSegments,
          words: ['second', 'first'],
        }),
      })
    })

    await page.goto('/games/fill-blanks')
    await waitForHydration(page)
    await compactTakeButton(page).click()
    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${COPY_ID}$`))

    await setEditorContent(page, 'Adapted Chores', 'english', customSegments, customBlanks)
    await page.getByRole('button', { name: /^Сохранить$/i }).click()
    await page.getByRole('link', { name: /Пройти задание|Try it/i }).click()

    await expect(page).toHaveURL(new RegExp(`/play/${ALT_SHARE_TOKEN}$`))
    await expect(page.locator('.intro-player--light')).toBeVisible()
    await startIntro(page)
    await tapPlaceWord(page, 'first', 0)
    await tapPlaceWord(page, 'second', 1)
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()
  })
})
