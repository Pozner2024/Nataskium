import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { LIBRARY_PLAY_ROUTES_BASE_PATH, type LibraryPlayRouterDeps, makeLibraryPlayRouter } from '../src/features/library'
import { AppError } from '../src/shared/errors'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'

const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const NUMBER = 12
const NOT_FOUND = 404
const BAD_REQUEST = 400
const TOO_MANY_REQUESTS = 429
const WINDOW_MS = 60_000
const MAX_TRACKED_KEYS = 100
const GENEROUS_LIMIT = 1000
const RESULT = { percent: 100, grade: '5', correctCount: 1, partialCount: 0, totalCount: 1 }

// Валидные тела: невалидное тело дало бы 400 раньше разбора номера
const ROUTES = [
  { method: 'GET', suffix: '', body: undefined },
  { method: 'POST', suffix: '/check', body: { version: 'v1', questionIndex: 0, selected: [0] } },
  { method: 'POST', suffix: '/finish', body: { version: 'v1', answers: [[0]] } },
  { method: 'POST', suffix: '/matching/finish', body: { version: 'v1', answers: ['кот'] } },
  { method: 'POST', suffix: '/true-false/check', body: { version: 'v1', index: 0, answer: true } },
  { method: 'POST', suffix: '/true-false/finish', body: { version: 'v1', answers: [true] } },
  { method: 'POST', suffix: '/fill-blanks/finish', body: { version: 'v1', answers: ['Париж'] } },
  { method: 'POST', suffix: '/group-sort/finish', body: { version: 'v1', answers: [{ item: 'Яблоко', groupIndex: 0 }, { item: 'Груша', groupIndex: 0 }, { item: 'Морковь', groupIndex: 1 }, { item: 'Огурец', groupIndex: 1 }] } },
  { method: 'POST', suffix: '/anagram/check', body: { version: 'v1', index: 0, answer: 'Париж' } },
  { method: 'POST', suffix: '/anagram/finish', body: { version: 'v1', answers: ['Париж', 'Сена'] } },
  { method: 'POST', suffix: '/rank-order/finish', body: { version: 'v1', order: ['Раз', 'Два', 'Три'] } },
  { method: 'POST', suffix: '/rank-order/check', body: { version: 'v1', order: ['Раз', 'Два', 'Три'] } },
  { method: 'POST', suffix: '/crossword/check', body: { version: 'v1', wordIndex: 0, answer: 'Марс' } },
  { method: 'POST', suffix: '/crossword/finish', body: { version: 'v1', answers: ['Марс', 'Луна', 'Солнце', null] } },
  { method: 'POST', suffix: '/word-search/check', body: { version: 'v1', startRow: 0, startCol: 0, endRow: 0, endCol: 3 } },
  { method: 'POST', suffix: '/word-search/finish', body: { version: 'v1', found: [] } },
  { method: 'POST', suffix: '/short-answer/check', body: { version: 'v1', questionIndex: 0, answer: 'Париж' } },
  { method: 'POST', suffix: '/short-answer/finish', body: { version: 'v1', answers: ['Париж', null] } },
  { method: 'POST', suffix: '/missing-letters/check', body: { version: 'v1', itemIndex: 0, answers: ['о'] } },
  { method: 'POST', suffix: '/missing-letters/finish', body: { version: 'v1', answers: ['о', null] } },
  { method: 'POST', suffix: '/combo/check', body: { version: 'v1', blockIndex: 0, answer: { kind: 'truefalse', answer: true } } },
  { method: 'POST', suffix: '/combo/finish', body: { version: 'v1', answers: [null] } },
] as const

const INVALID_NUMBERS = ['abc', '0', '-1', '2147483648', '12.5']

const limiter = (max = GENEROUS_LIMIT) => createRateLimiter({ max, windowMs: WINDOW_MS, maxTrackedKeys: MAX_TRACKED_KEYS })

function setup(overrides: Partial<LibraryPlayRouterDeps> = {}) {
  const fakes = {
    findShareToken: vi.fn(async (_number: number) => SHARE_TOKEN),
    getPlayActivity: vi.fn(async (_token: string) => ({
      type: 'truefalse' as const,
      trueFalse: { title: 'T', showAnswers: true, shuffleQuestions: false, version: 'v1', timer: { mode: 'none' as const }, introTheme: 'nataskium-day' as const, statements: ['a'] },
    })),
    checkAnswer: vi.fn(async () => ({ correct: [0] })),
    finishQuiz: vi.fn(async () => ({ result: RESULT })),
    finishMatching: vi.fn(async () => ({ result: RESULT })),
    checkTrueFalse: vi.fn(async () => ({ correct: true })),
    finishTrueFalse: vi.fn(async () => ({ result: RESULT })),
    finishFillBlanks: vi.fn(async () => ({ result: RESULT })),
    finishGroupSort: vi.fn(async () => ({ result: RESULT })),
    checkAnagram: vi.fn(async () => ({ correct: true, rightWord: 'Париж' })),
    finishAnagram: vi.fn(async () => ({ result: RESULT })),
    checkCrossword: vi.fn(async () => ({ correct: true })),
    finishCrossword: vi.fn(async () => ({ result: RESULT })),
    checkWordSearch: vi.fn(async () => ({ matched: false as const })),
    finishWordSearch: vi.fn(async () => ({ result: RESULT })),
    checkRankOrder: vi.fn(async () => ({ correctPositions: [true, true, true], allCorrect: true })),
    finishRankOrder: vi.fn(async () => ({ result: RESULT })),
    checkShortAnswer: vi.fn(async () => ({ correct: true, correctAnswer: 'Париж' })),
    finishShortAnswer: vi.fn(async () => ({ result: RESULT })),
    checkMissingLetters: vi.fn(async () => ({ results: [], correctAnswers: [] })),
    finishMissingLetters: vi.fn(async () => ({ result: RESULT })),
    checkCombo: vi.fn(async () => ({ kind: 'truefalse' as const, correct: true })),
    finishCombo: vi.fn(async () => ({ result: RESULT })),
  }
  const deps: LibraryPlayRouterDeps = {
    ...fakes,
    clientIp: () => '127.0.0.1',
    limiters: { get: limiter(), check: limiter(), finish: limiter() },
    ...overrides,
  }
  const app = new Hono()
  app.onError(makeErrorHandler(false))
  app.route(LIBRARY_PLAY_ROUTES_BASE_PATH, makeLibraryPlayRouter(deps))
  const call = (method: string, path: string, body?: unknown) =>
    app.request(`${LIBRARY_PLAY_ROUTES_BASE_PATH}${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const playCalls = () =>
    [
      fakes.getPlayActivity,
      fakes.checkAnswer,
      fakes.finishQuiz,
      fakes.finishMatching,
      fakes.checkTrueFalse,
      fakes.finishTrueFalse,
      fakes.finishFillBlanks,
      fakes.finishGroupSort,
      fakes.checkAnagram,
      fakes.finishAnagram,
      fakes.finishRankOrder,
      fakes.checkRankOrder,
      fakes.checkCrossword,
      fakes.finishCrossword,
      fakes.checkWordSearch,
      fakes.finishWordSearch,
      fakes.checkShortAnswer,
      fakes.finishShortAnswer,
      fakes.checkMissingLetters,
      fakes.finishMissingLetters,
      fakes.checkCombo,
      fakes.finishCombo,
    ].reduce(
      (sum, fn) => sum + fn.mock.calls.length,
      0,
    )
  return { deps: fakes, call, playCalls }
}

describe('/api/library/play: номер', () => {
  for (const route of ROUTES) {
    it(`${route.method} <номер>${route.suffix}: невалидный номер — 404 «Quiz not found» без поиска задания`, async () => {
      const { deps, call, playCalls } = setup()

      for (const raw of INVALID_NUMBERS) {
        const response = await call(route.method, `/${raw}${route.suffix}`, route.body)
        expect(response.status).toBe(NOT_FOUND)
        expect(await response.json()).toEqual({ error: 'Quiz not found' })
      }
      expect(deps.findShareToken).not.toHaveBeenCalled()
      expect(playCalls()).toBe(0)
    })
  }

  it('use-case игры получает shareToken от резолвера, а не номер из адреса', async () => {
    const { deps, call } = setup()

    for (const route of ROUTES) expect((await call(route.method, `/${NUMBER}${route.suffix}`, route.body)).status).toBe(200)

    expect(deps.findShareToken.mock.calls.map(([number]) => number)).toEqual(ROUTES.map(() => NUMBER))
    expect(deps.getPlayActivity).toHaveBeenCalledWith(SHARE_TOKEN)
    expect(deps.checkAnswer).toHaveBeenCalledWith(SHARE_TOKEN, ROUTES[1].body)
    expect(deps.finishQuiz).toHaveBeenCalledWith(SHARE_TOKEN, ROUTES[2].body)
    expect(deps.finishMatching).toHaveBeenCalledWith(SHARE_TOKEN, ROUTES[3].body)
    expect(deps.checkTrueFalse).toHaveBeenCalledWith(SHARE_TOKEN, ROUTES[4].body)
    expect(deps.finishTrueFalse).toHaveBeenCalledWith(SHARE_TOKEN, ROUTES[5].body)
    expect(deps.finishFillBlanks).toHaveBeenCalledWith(SHARE_TOKEN, ROUTES[6].body)
  })

  it('ответ игры отдаётся как есть, shareToken в него не добавляется', async () => {
    const { call } = setup()

    const text = await (await call('GET', `/${NUMBER}`)).text()

    expect(text).not.toContain(SHARE_TOKEN)
    expect(JSON.parse(text)).toMatchObject({ type: 'truefalse' })
  })

  it('ответы и ошибки не кешируются: они зависят от входа', async () => {
    const { call } = setup()

    for (const path of [`/${NUMBER}`, '/abc']) {
      expect((await call('GET', path)).headers.get('cache-control')).toBe('private, no-store')
    }
  })

  it('резолвер не нашёл опубликованное задание — его 404, игра не вызывается', async () => {
    const findShareToken = vi.fn(async () => {
      throw new AppError(NOT_FOUND, 'Quiz not found')
    })
    const { call, playCalls } = setup({ findShareToken })

    for (const route of ROUTES) expect((await call(route.method, `/${NUMBER}${route.suffix}`, route.body)).status).toBe(NOT_FOUND)
    expect(playCalls()).toBe(0)
  })

  it('невалидное тело — 400 раньше номера и резолвера, как у /api/play', async () => {
    const { deps, call } = setup()

    for (const route of ROUTES.filter((item) => item.method === 'POST')) {
      expect((await call('POST', `/abc${route.suffix}`, { version: '' })).status).toBe(BAD_REQUEST)
    }
    expect(deps.findShareToken).not.toHaveBeenCalled()
  })
})

describe('/api/library/play: вошедший учитель', () => {
  it('каждый маршрут игры передаёт id учителя и шаблон в use-case', async () => {
    const { deps, call } = setup({
      optionalAuth: async (c, next) => {
        c.set('optionalTeacherId', 'teacher-1')
        await next()
      },
    })
    const context = { template: 'anagram', requesterTeacherId: 'teacher-1' }

    for (const route of ROUTES) {
      expect((await call(route.method, `/${NUMBER}${route.suffix}?template=anagram`, route.body)).status).toBe(200)
    }
    expect(deps.getPlayActivity).toHaveBeenCalledWith(SHARE_TOKEN, context)
    for (const fn of [deps.checkAnswer, deps.finishQuiz, deps.finishMatching, deps.checkTrueFalse, deps.finishTrueFalse,
      deps.finishFillBlanks, deps.finishGroupSort, deps.checkAnagram, deps.finishAnagram, deps.finishRankOrder]) {
      expect(fn).toHaveBeenCalledWith(SHARE_TOKEN, expect.anything(), context)
    }
  })
})

describe('/api/library/play: лимиты', () => {
  it('GET под лимитером get, check — под check, finish — под finish', async () => {
    const { call } = setup({ limiters: { get: limiter(1), check: limiter(1), finish: limiter(1) } })

    expect((await call('GET', `/${NUMBER}`)).status).toBe(200)
    expect((await call('GET', `/${NUMBER}`)).status).toBe(TOO_MANY_REQUESTS)
    expect((await call('POST', `/${NUMBER}/check`, ROUTES[1].body)).status).toBe(200)
    expect((await call('POST', `/${NUMBER}/true-false/check`, ROUTES[4].body)).status).toBe(TOO_MANY_REQUESTS)
    expect((await call('POST', `/${NUMBER}/finish`, ROUTES[2].body)).status).toBe(200)
    expect((await call('POST', `/${NUMBER}/matching/finish`, ROUTES[3].body)).status).toBe(TOO_MANY_REQUESTS)
    expect((await call('POST', `/${NUMBER}/true-false/finish`, ROUTES[5].body)).status).toBe(TOO_MANY_REQUESTS)
    expect((await call('POST', `/${NUMBER}/fill-blanks/finish`, ROUTES[6].body)).status).toBe(TOO_MANY_REQUESTS)
    expect((await call('POST', `/${NUMBER}/rank-order/finish`, ROUTES[10].body)).status).toBe(TOO_MANY_REQUESTS)
  })
})
