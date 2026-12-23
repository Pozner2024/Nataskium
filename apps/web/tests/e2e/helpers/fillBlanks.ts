import { QUESTION_POINTS, summarizeQuiz, type GradingScaleType, type QuizResult } from '@nataskium/shared/grading'
import { expect, type Locator, type Page } from '@playwright/test'

export type { GradingScaleType }
export type PlayResult = QuizResult

export const SIGNED_IN_HINT_KEY = 'nataskium-signed-in'
export const SHARE_TOKEN = 'DDDDDDDDDDDDDDDDDDDDDD'
export const ALT_SHARE_TOKEN = 'EEEEEEEEEEEEEEEEEEEEEE'
export const ACTIVITY_ID = '11111111-2222-4333-8444-555555555555'
export const COPY_ID = '66666666-7777-4888-9999-aaaaaaaaaaaa'
export const LIBRARY_NUMBER = 42
export const VERSION_V1 = 'v1'
export const VERSION_V2 = 'v2'
export const CREATED_AT = '2026-11-20T10:00:00.000Z'

const DRAG_LIFT_OFFSET_PX = 20
const DRAG_LIFT_STEPS = 4
const DRAG_MOVE_STEPS = 12
const CHECK_BUTTON_RE = /^(Проверить|Check|Prüfen|Vérifier)$/i
const RETURN_BUTTON_RE = /^(Вернуть|Put the word|Return|Wort .* zurücklegen|Remettre)/i

export type IntroThemeKey = 'nataskium-night' | 'nataskium-day'
export type QuizTimer = { mode: 'none' } | { mode: 'stopwatch' } | { mode: 'limit'; seconds: number }

export type PlayFillBlanksPayload = {
  type: 'fillblanks'
  title: string
  showAnswers: boolean
  version: string
  timer: QuizTimer
  introTheme: IntroThemeKey
  segments: string[]
  words: string[]
}

export type TeacherFillBlanksPayload = {
  id: string
  title: string
  shareToken: string
  joinCode: string
  showAnswers: boolean
  gradingScale: GradingScaleType | null
  group: string
  timer: QuizTimer
  introTheme: IntroThemeKey
  segments: string[]
  blanks: string[]
  createdAt: string
  updatedAt: string
}

export type PlayFinishResponse = {
  result: PlayResult
  review?: {
    blanks: string[]
    results: boolean[]
  }
}

export const TEACHER_SESSION = {
  accessToken: 'e2e-access-token',
  teacher: {
    id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
    email: 'qa-anna@example.test',
    displayName: 'Анна',
    hasPassword: true,
    hasGoogle: false,
  },
}

export const LIBRARY_GROUPS = {
  groups: [
    { slug: 'english', names: { ru: 'Английский язык', en: 'English', de: 'Englisch', fr: 'Anglais' } },
    { slug: 'geography', names: { ru: 'География', en: 'Geography', de: 'Geografie', fr: 'Géographie' } },
    { slug: 'other', names: { ru: 'Другое', en: 'Other', de: 'Sonstiges', fr: 'Autre' } },
  ],
}

export const CHORES_STORY = {
  title: 'Household Chores',
  segments: [
    "Good morning, kids! Don't forget to do the chores!\nLinda, be a good girl and ",
    ' the cat.\nThen ',
    ' all the plants.\nSam, please ',
    ' the table after breakfast\nand ',
    ' the dishwasher. Then ',
    ' the\ncarpet.\nPhilip, please ',
    " the washing in the\ngarden. And don't forget to ",
    ' your bed!',
  ],
  blanks: ['feed', 'water', 'clear', 'load', 'vacuum', 'hang out', 'make'],
  words: ['make', 'load', 'vacuum', 'hang out', 'feed', 'clear', 'water'],
}

export const SIMPLE_THREE = {
  title: 'Morning Routine',
  segments: ['I ', ' early, ', ' coffee, and ', ' to work.'],
  blanks: ['wake up', 'drink', 'walk'],
  words: ['walk', 'wake up', 'drink'],
}

export function computeFillBlanksResult(
  answers: readonly (string | null)[],
  blanks: readonly string[],
  scale: GradingScaleType | null,
): PlayFinishResponse & { results: boolean[] } {
  const results = blanks.map((expected, index) => answers[index] === expected)
  if (blanks.length === 0) {
    return {
      result: { percent: 0, grade: null, correctCount: 0, partialCount: 0, totalCount: 0 },
      results,
    }
  }
  const points = results.map((isCorrect) => (isCorrect ? QUESTION_POINTS : 0))
  return {
    result: summarizeQuiz(points, scale),
    results,
  }
}

export function buildPlayPayload(overrides: Partial<PlayFillBlanksPayload> = {}): PlayFillBlanksPayload {
  return {
    type: 'fillblanks',
    title: SIMPLE_THREE.title,
    showAnswers: true,
    version: VERSION_V1,
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    segments: [...SIMPLE_THREE.segments],
    words: [...SIMPLE_THREE.words],
    ...overrides,
  }
}

export function buildTeacherPayload(overrides: Partial<TeacherFillBlanksPayload> = {}): TeacherFillBlanksPayload {
  return {
    id: ACTIVITY_ID,
    title: SIMPLE_THREE.title,
    shareToken: SHARE_TOKEN,
    joinCode: '5678',
    showAnswers: true,
    gradingScale: 'five',
    group: 'english',
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
    segments: [...SIMPLE_THREE.segments],
    blanks: [...SIMPLE_THREE.blanks],
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  }
}

export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
}

export async function signInOnReload(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    if (window.top === window) localStorage.setItem(key, '1')
  }, SIGNED_IN_HINT_KEY)
  await page.route((url) => url.pathname === '/api/auth/refresh', (route) => route.fulfill({ json: TEACHER_SESSION }))
}

export async function startIntro(page: Page): Promise<void> {
  await page.locator('.intro-player__start-button').click()
}

export type MockPlayApiOptions = {
  token?: string
  title?: string
  showAnswers?: boolean
  version?: string
  timer?: QuizTimer
  introTheme?: IntroThemeKey
  segments?: string[]
  blanks?: string[]
  words?: string[]
  secondGetWords?: string[]
  secondGetVersion?: string
  gradingScale?: GradingScaleType | null
  getStatuses?: number[]
  finishStatuses?: number[]
  finishDelayMs?: number
  customFinishResult?: (answers: (string | null)[]) => PlayFinishResponse
}

export type PlayApiCalls = {
  get: number
  finish: { version: string; answers: (string | null)[] }[]
  unexpected: string[]
  rawGetBodies: string[]
}

export async function mockPlayApi(page: Page, options: MockPlayApiOptions = {}): Promise<PlayApiCalls> {
  const token = options.token ?? SHARE_TOKEN
  const blanks = options.blanks ?? SIMPLE_THREE.blanks
  const words = options.words ?? SIMPLE_THREE.words
  const showAnswers = options.showAnswers ?? true
  const gradingScale = options.gradingScale === undefined ? 'five' : options.gradingScale
  const calls: PlayApiCalls = {
    get: 0,
    finish: [],
    unexpected: [],
    rawGetBodies: [],
  }

  await page.route((url) => url.pathname.startsWith('/api/play/'), async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())

    if (request.method() === 'POST' && pathname.endsWith(`/${token}/fill-blanks/finish`)) {
      const body = request.postDataJSON() as { version: string; answers: (string | null)[] }
      calls.finish.push(body)
      const attemptIndex = calls.finish.length - 1
      const status = options.finishStatuses?.[attemptIndex] ?? 200
      if (options.finishDelayMs && options.finishDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, options.finishDelayMs))
      }
      if (status === 409) {
        return route.fulfill({ status: 409, json: { error: 'quiz_changed' } })
      }
      if (status >= 400) {
        return route.fulfill({ status, json: { error: 'request_failed' } })
      }
      if (options.customFinishResult) {
        return route.fulfill({ json: options.customFinishResult(body.answers) })
      }
      const computed = computeFillBlanksResult(body.answers, blanks, gradingScale)
      const responseBody: PlayFinishResponse = {
        result: computed.result,
        ...(showAnswers ? { review: { blanks: [...blanks], results: computed.results } } : {}),
      }
      return route.fulfill({ json: responseBody })
    }

    if (request.method() === 'GET' && pathname.endsWith(`/api/play/${token}`)) {
      calls.get += 1
      const status = options.getStatuses?.[calls.get - 1] ?? 200
      if (status >= 400) {
        return route.fulfill({ status, json: { error: status === 404 ? 'not_found' : 'failed' } })
      }
      const payload = buildPlayPayload({
        title: options.title ?? SIMPLE_THREE.title,
        showAnswers,
        version: calls.get > 1 && options.secondGetVersion ? options.secondGetVersion : (options.version ?? VERSION_V1),
        timer: options.timer ?? { mode: 'none' },
        introTheme: options.introTheme ?? 'nataskium-night',
        segments: options.segments ?? SIMPLE_THREE.segments,
        words: calls.get > 1 && options.secondGetWords ? options.secondGetWords : words,
      })
      calls.rawGetBodies.push(JSON.stringify(payload))
      return route.fulfill({ json: payload })
    }

    calls.unexpected.push(`${request.method()} ${pathname}`)
    return route.abort()
  })

  return calls
}

export function wordBankList(page: Page): Locator {
  return page.locator('.intro-player').getByRole('list').first()
}

export function wordChip(page: Page, word: string): Locator {
  return wordBankList(page).getByRole('button', { name: word, exact: true })
}

export function blankSlots(page: Page): Locator {
  return page
    .locator('.entrance-card button:not(ul button, [role="list"] button)')
    .filter({ hasNotText: CHECK_BUTTON_RE })
    .filter({ hasNotText: RETURN_BUTTON_RE })
}

export function blankSlot(page: Page, index: number): Locator {
  return blankSlots(page).nth(index)
}

export function visibleCheckButton(page: Page): Locator {
  return page.locator('.intro-player').getByRole('button', { name: CHECK_BUTTON_RE }).locator('visible=true')
}

export function progressCounter(page: Page): Locator {
  return page.locator('.intro-player').getByText(/\b\d+\s*\/\s*\d+\b/).first()
}

export async function dragByPointer(page: Page, source: Locator, destination: Locator): Promise<void> {
  await source.scrollIntoViewIfNeeded()
  await destination.scrollIntoViewIfNeeded()
  const sourceBox = await source.boundingBox()
  const destBox = await destination.boundingBox()
  if (sourceBox === null || destBox === null) {
    throw new Error('Missing bounding box for pointer drag-and-drop')
  }
  const startX = sourceBox.x + sourceBox.width / 2
  const startY = sourceBox.y + sourceBox.height / 2

  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX, startY + DRAG_LIFT_OFFSET_PX, { steps: DRAG_LIFT_STEPS })
  await page.mouse.move(destBox.x + destBox.width / 2, destBox.y + destBox.height / 2, { steps: DRAG_MOVE_STEPS })
  // У края экрана текст прокручивается сам: ведём слово за пропуском, пока он не остановится
  let aimedY = destBox.y
  await expect(async () => {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    // Подсказка в пустом банке исчезает, когда слово поднято: тогда остаёмся на прежнем месте
    if ((await destination.count()) === 0) return
    const box = await destination.boundingBox()
    if (box === null) return
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    const isSettled = box.y === aimedY
    aimedY = box.y
    expect(isSettled).toBe(true)
  }).toPass({ intervals: [50], timeout: 5000 })
  await page.mouse.up()
}

export async function tapPlaceWord(page: Page, word: string, slotIndex: number): Promise<void> {
  await wordChip(page, word).click()
  await blankSlot(page, slotIndex).click()
}

export async function assertZeroHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

export type ThemeTokensSnapshot = {
  isLight: boolean
  text: string
  sticky: string
  surface: string
  accent: string
  ok: string
  bad: string
}

export async function readComputedTokens(page: Page): Promise<ThemeTokensSnapshot> {
  return page.evaluate(() => {
    const player = document.querySelector('.intro-player')
    if (!player) throw new Error('Missing .intro-player element')
    const styles = getComputedStyle(player)
    return {
      isLight: player.classList.contains('intro-player--light'),
      text: styles.getPropertyValue('--g-text').trim(),
      sticky: styles.getPropertyValue('--g-sticky').trim(),
      surface: styles.getPropertyValue('--g-surface').trim(),
      accent: styles.getPropertyValue('--g-accent').trim(),
      ok: styles.getPropertyValue('--g-ok').trim(),
      bad: styles.getPropertyValue('--g-bad').trim(),
    }
  })
}

export function formatMarkedText(segments: readonly string[], blanks: readonly string[]): string {
  let result = segments[0] ?? ''
  for (let i = 0; i < blanks.length; i += 1) {
    result += `[${blanks[i] ?? ''}]${segments[i + 1] ?? ''}`
  }
  return result
}

export async function setEditorContent(page: Page, title: string, groupSlug: string, segments: readonly string[], blanks: readonly string[]): Promise<void> {
  const titleInput = page.locator('#fill-blanks-title')
  await titleInput.fill(title)
  await page.locator('#quiz-group').selectOption(groupSlug)
  const bodyTextbox = page.locator('#fill-blanks-text')
  await bodyTextbox.fill(formatMarkedText(segments, blanks))
}

export function toTimerSeconds(clockText: string): number {
  const [minutes = '0', seconds = '0'] = clockText.trim().split(':')
  return Number(minutes) * 60 + Number(seconds)
}

export async function spyClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as unknown as { __copiedText?: string }
    const clipboard = {
      writeText: async (text: string) => {
        win.__copiedText = text
      },
    }
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: clipboard,
    })
  })
}

export async function readCopiedText(page: Page): Promise<string | undefined> {
  return page.evaluate(() => (window as unknown as { __copiedText?: string }).__copiedText)
}

export type TeacherApiCalls = {
  creates: Record<string, unknown>[]
  gets: string[]
  patches: { id: string; body: Record<string, unknown>; ifMatch: string | null }[]
  deletes: string[]
  unexpected: string[]
}

export type MockTeacherApiOptions = {
  activity?: TeacherFillBlanksPayload
  quizzesList?: unknown[]
  getStatus?: number
  createStatus?: number
  patchStatus?: number
  deleteStatus?: number
}

export async function mockTeacherApi(page: Page, options: MockTeacherApiOptions = {}): Promise<TeacherApiCalls> {
  const calls: TeacherApiCalls = {
    creates: [],
    gets: [],
    patches: [],
    deletes: [],
    unexpected: [],
  }
  let current = options.activity ? { ...options.activity } : buildTeacherPayload()
  const etag = () => `"${current.id}:${current.updatedAt}"`

  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()

    if (pathname === '/api/auth/refresh') {
      return route.fulfill({ json: TEACHER_SESSION })
    }
    if (pathname === '/api/library/groups' && method === 'GET') {
      return route.fulfill({ json: LIBRARY_GROUPS })
    }
    if (pathname === '/api/folders' && method === 'GET') {
      return route.fulfill({ json: { folders: [] } })
    }
    if (pathname === '/api/quizzes' && method === 'GET') {
      const items = options.quizzesList ?? [
        {
          id: current.id,
          type: 'fillblanks',
          title: current.title,
          shareToken: current.shareToken,
          joinCode: current.joinCode,
          folderId: null,
          questionCount: current.blanks.length,
          gradingScale: current.gradingScale,
          groupSlug: current.group,
          introTheme: current.introTheme,
          thumbnail: { type: 'fillblanks', segments: current.segments.slice(0, 2), blankCount: current.blanks.length },
          createdAt: current.createdAt,
          updatedAt: current.updatedAt,
        },
      ]
      return route.fulfill({ json: { quizzes: items } })
    }
    if (pathname === '/api/fill-blanks' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>
      calls.creates.push(body)
      if ((options.createStatus ?? 201) >= 400) {
        return route.fulfill({
          status: options.createStatus,
          json: { error: options.createStatus === 409 ? 'Quiz limit reached' : 'Save failed' },
        })
      }
      current = { ...current, ...body } as TeacherFillBlanksPayload
      return route.fulfill({ status: 201, headers: { etag: etag() }, json: current })
    }
    if (pathname.startsWith('/api/fill-blanks/')) {
      const id = pathname.slice('/api/fill-blanks/'.length)
      if (method === 'GET') {
        calls.gets.push(id)
        if ((options.getStatus ?? 200) >= 400) {
          return route.fulfill({ status: options.getStatus, json: { error: 'Not found' } })
        }
        return route.fulfill({ headers: { etag: etag() }, json: current })
      }
      if (method === 'PATCH') {
        const body = request.postDataJSON() as Record<string, unknown>
        const ifMatch = await request.headerValue('if-match')
        calls.patches.push({ id, body, ifMatch })
        if (!ifMatch || ifMatch === '*') {
          return route.fulfill({ status: 428, json: { error: 'A specific activity revision is required' } })
        }
        if (ifMatch !== etag()) return route.fulfill({ status: 412, json: { error: 'Activity was updated' } })
        if ((options.patchStatus ?? 200) >= 400) {
          return route.fulfill({ status: options.patchStatus, json: { error: 'Patch failed' } })
        }
        current = { ...current, ...body, updatedAt: new Date(Date.parse(current.updatedAt) + 1).toISOString() } as TeacherFillBlanksPayload
        return route.fulfill({ headers: { etag: etag() }, json: current })
      }
      if (method === 'DELETE') {
        calls.deletes.push(id)
        if ((options.deleteStatus ?? 204) >= 400) {
          return route.fulfill({ status: options.deleteStatus, json: { error: 'Delete failed' } })
        }
        return route.fulfill({ status: 204 })
      }
    }

    calls.unexpected.push(`${method} ${pathname}`)
    return route.abort()
  })

  return calls
}
