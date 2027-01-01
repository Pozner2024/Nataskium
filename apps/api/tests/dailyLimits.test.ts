import { Hono, type MiddlewareHandler } from 'hono'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRODUCTION_LIMITS } from '../src/features/auth/limits'
import { makeAuthLimiters } from '../src/features/auth/infrastructure/authLimiters'
import { LIBRARY_LIMITS, makeLibraryRouter } from '../src/features/library'
import { createRateLimiter, makeErrorHandler } from '../src/shared/middleware'
import { createTestApp, fromIp } from './fakes/testApp'

const CREATED = 201
const BAD_REQUEST = 400
const TOO_MANY_REQUESTS = 429
const MS_PER_HOUR = 60 * 60 * 1000
const MAX_TRACKED_KEYS = 100
const TEACHER_HEADER = 'x-teacher'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('«Взять себе»: суточный лимит на учителя', () => {
  function setup() {
    const limiter = (limit: { max: number; windowMs: number }) => createRateLimiter({ ...limit, maxTrackedKeys: MAX_TRACKED_KEYS })
    const takeLibraryQuiz = vi.fn(async () => ({ id: 'copy' }))
    const requireAuth: MiddlewareHandler = async (c, next) => {
      c.set('teacherId', c.req.header(TEACHER_HEADER) ?? '')
      await next()
    }
    const deps = {
      listLibraryGroups: vi.fn(),
      listLibraryQuizzes: vi.fn(),
      takeLibraryQuiz,
      requireAuth,
      clientIp: () => '192.0.2.1',
      limiters: {
        groups: limiter(LIBRARY_LIMITS.groups),
        list: limiter(LIBRARY_LIMITS.list),
        search: limiter(LIBRARY_LIMITS.search),
        takePerIp: limiter(LIBRARY_LIMITS.take.perIp),
        takePerTeacher: limiter(LIBRARY_LIMITS.take.perTeacher),
        takePerTeacherDay: limiter(LIBRARY_LIMITS.take.perTeacherDay),
      },
    } as unknown as Parameters<typeof makeLibraryRouter>[0]
    const app = new Hono().route('/', makeLibraryRouter(deps))
    app.onError(makeErrorHandler(false))
    const take = async (teacher: string) => (await app.request('/12/take', { method: 'POST', headers: { [TEACHER_HEADER]: teacher } })).status
    return { take, takeLibraryQuiz }
  }

  it('после 50 копий за сутки — 429, другой учитель с того же адреса не задет', async () => {
    const { take, takeLibraryQuiz } = setup()
    for (let copy = 0; copy < LIBRARY_LIMITS.take.perTeacherDay.max; copy++) {
      if (copy === LIBRARY_LIMITS.take.perTeacher.max) vi.advanceTimersByTime(MS_PER_HOUR)
      expect(await take('anna')).toBe(CREATED)
    }
    vi.advanceTimersByTime(MS_PER_HOUR)

    expect(await take('anna')).toBe(TOO_MANY_REQUESTS)
    expect(await take('boris')).toBe(CREATED)
    expect(takeLibraryQuiz).toHaveBeenCalledTimes(LIBRARY_LIMITS.take.perTeacherDay.max + 1)
  })
})

describe('регистрация: суточный лимит на адрес', () => {
  it('ниже общего суточного потолка писем регистрации', () => {
    expect(PRODUCTION_LIMITS.registerPerIpDay.max).toBeLessThan(PRODUCTION_LIMITS.registrationEmailsTotalPerDay.max)
  })

  it('маршрут регистрации отклоняет лишний запрос по суточному лимиту, другой адрес не задет', async () => {
    const app = createTestApp({ limits: { registerPerIpDay: { max: 2, windowMs: 24 * MS_PER_HOUR } } })
    const register = async (ip: string) =>
      (await app.request('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, fromIp(ip))).status

    expect(await register('192.0.2.1')).toBe(BAD_REQUEST)
    expect(await register('192.0.2.1')).toBe(BAD_REQUEST)
    expect(await register('192.0.2.1')).toBe(TOO_MANY_REQUESTS)
    expect(await register('192.0.2.2')).toBe(BAD_REQUEST)
  })

  it('20 за сутки с одного адреса, дальше отказ', () => {
    const { registerPerIpDay } = makeAuthLimiters(PRODUCTION_LIMITS)
    for (let attempt = 0; attempt < PRODUCTION_LIMITS.registerPerIpDay.max; attempt++) {
      expect(registerPerIpDay.hit('192.0.2.1').allowed).toBe(true)
    }
    vi.advanceTimersByTime(MS_PER_HOUR)
    expect(registerPerIpDay.hit('192.0.2.1').allowed).toBe(false)
    expect(registerPerIpDay.hit('192.0.2.2').allowed).toBe(true)
  })
})
