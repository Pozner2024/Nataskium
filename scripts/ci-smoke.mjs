import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { hash } from '@node-rs/argon2'
import { chromium } from '@playwright/test'

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Only for the isolated CI runner')
const ORIGIN = 'https://localhost'
const RETRY_DELAY_MS = 1_000
const RETRIES = 30
const REQUEST_TIMEOUT_MS = 5_000
const contextOptions = { baseURL: ORIGIN, locale: 'en-US', ignoreHTTPSErrors: true, reducedMotion: 'reduce' }
const quiz = {
  title: 'CI quiz',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  questions: [{
    text: 'Capital of France?',
    imageId: null,
    options: [
      { text: 'Paris', isCorrect: true, imageId: null },
      { text: 'Rome', isCorrect: false, imageId: null },
    ],
  }],
}

async function seedTeacher() {
  const id = randomUUID()
  const email = `qa-${id}@example.test`
  const password = randomBytes(16).toString('hex')
  const passwordHash = await hash(password)
  const result = spawnSync('docker', [
    'compose', '--env-file', '.env.smoke', '-p', 'nataskium-smoke', '-f', 'docker-compose.production.yml',
    'exec', '-T', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'nataskium_owner', '-d', 'nataskium',
  ], {
    input: `COPY teachers (id, email, password_hash, email_verified_at, updated_at) FROM STDIN;
${id}\t${email}\t${passwordHash}\tnow\tnow
\\.
`,
  })
  if (result.status !== 0) throw new Error('Cannot create CI fixture')
  return { email, password }
}

async function waitForProxy(request) {
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      const response = await request.get('/api/library/groups', { timeout: REQUEST_TIMEOUT_MS })
      if (response.ok() && Array.isArray((await response.json()).groups)) return
    } catch {
      // Первый запуск Caddy создаёт локальный сертификат.
    }
    await sleep(RETRY_DELAY_MS)
  }
  throw new Error('HTTPS API unavailable')
}

async function securePage(context, path) {
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.cspViolation = false
    document.addEventListener('securitypolicyviolation', () => { window.cspViolation = true })
  })
  const response = await page.goto(path)
  const headers = response?.headers()
  const policy = headers?.['content-security-policy'] ?? ''
  if (!response?.ok() || !policy.includes("'sha256-") || headers['referrer-policy'] !== 'no-referrer') {
    throw new Error('Missing production headers')
  }
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__ != null)
  return page
}

async function verifyCsp(page) {
  if (await page.evaluate(() => window.cspViolation)) throw new Error('CSP violation')
  await page.close()
}

let stage = 'starting Chromium'
const browser = await chromium.launch()
try {
  const teacher = await browser.newContext(contextOptions)
  stage = 'checking API, SSR and CSR'
  await waitForProxy(teacher.request)
  await verifyCsp(await securePage(teacher, '/en'))
  await verifyCsp(await securePage(teacher, '/en/auth/login'))

  stage = 'signing in and rotating the secure cookie'
  const headers = { origin: ORIGIN }
  const login = await teacher.request.post('/api/auth/login', { data: await seedTeacher(), headers })
  const cookie = (await teacher.cookies()).find(item => item.name === '__Secure-refresh_token')
  if (!login.ok() || !cookie?.secure || !cookie.httpOnly || cookie.sameSite !== 'Strict') throw new Error()
  const refresh = await teacher.request.post('/api/auth/refresh', { headers })
  if (!refresh.ok()) throw new Error()

  stage = 'creating a quiz'
  const response = await teacher.request.post('/api/quizzes', {
    data: quiz,
    headers: { ...headers, authorization: `Bearer ${(await refresh.json()).accessToken}` },
  })
  if (!response.ok()) throw new Error()
  const { shareToken } = (await response.json()).quiz
  const logout = await teacher.request.post('/api/auth/logout', { headers })
  if (!logout.ok() || (await teacher.request.post('/api/auth/refresh', { headers })).status() !== 401) throw new Error()
  await teacher.close()

  stage = 'completing a quiz in an anonymous browser'
  const student = await browser.newContext(contextOptions)
  const page = await securePage(student, `/en/play/${shareToken}`)
  await page.locator('.intro-player__start-button').click()
  await page.getByRole('button', { name: 'Paris', exact: true }).click()
  await page.getByText('100%', { exact: true }).waitFor()
  await page.getByText('Grade: 5', { exact: true }).waitFor()
  await verifyCsp(page)
  await student.close()
} catch {
  // Ошибки Playwright могут содержать адрес страницы с токеном.
  console.error(`Production smoke failed while ${stage}`)
  process.exitCode = 1
} finally {
  await browser.close()
}
