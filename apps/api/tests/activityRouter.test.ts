import { crosswordInputSchema } from '@nataskium/shared/schemas'
import { Hono } from 'hono'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '../src/shared/errors'
import { type RateLimiter, makeErrorHandler } from '../src/shared/middleware'
import { makeActivityRouter } from '../src/shared/presentation'

const ID = '00000000-0000-4000-8000-000000000001'
const UPDATED_AT = new Date('2026-12-24T08:00:00.000Z')
const ETAG = `"${ID}:${UPDATED_AT.toISOString()}"`
const INPUT = {
  title: 'Слова',
  showAnswers: true,
  gradingScale: null,
  content: {
    width: 3,
    height: 3,
    words: [
      { word: 'Кот', clue: 'Питомец', row: 0, col: 0, direction: 'across' },
      { word: 'Ток', clue: 'Электричество', row: 0, col: 2, direction: 'down' },
      { word: 'Сок', clue: 'Напиток', row: 2, col: 0, direction: 'across' },
    ],
  },
}

const calls: string[] = []
const activity = { id: ID, updatedAt: UPDATED_AT }
const operations = {
  get: vi.fn(async () => activity),
  create: vi.fn(async () => activity),
  update: vi.fn(async () => activity),
  remove: vi.fn(async () => undefined),
}

function limiter(name: string): RateLimiter {
  const middleware: RateLimiter['middleware'] = () => async (_c, next) => {
    calls.push(name)
    await next()
  }
  return { middleware } as RateLimiter
}

function request(method: string, path: string, body?: unknown, ifMatch?: string) {
  const app = new Hono()
  app.onError(makeErrorHandler(false))
  app.route('/', makeActivityRouter({
    ...operations,
    requireAuth: async (_c, next) => {
      calls.push('auth')
      await next()
    },
    limiters: { read: limiter('read'), write: limiter('write'), create: limiter('create') },
    inputSchema: crosswordInputSchema,
    notFound: () => new AppError(404, 'Sample not found'),
    toResponse: ({ id }) => ({ id }),
  }))
  const headers = { 'content-type': 'application/json', ...(ifMatch === undefined ? {} : { 'if-match': ifMatch }) }
  return app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
}

beforeEach(() => {
  calls.length = 0
  vi.clearAllMocks()
})

describe('makeActivityRouter', () => {
  it.each([
    ['POST', '/', INPUT, 201, ['auth', 'write', 'create']],
    ['GET', `/${ID}`, undefined, 200, ['auth', 'read']],
    ['PATCH', `/${ID}`, INPUT, 200, ['auth', 'write']],
    ['DELETE', `/${ID}`, undefined, 204, ['auth', 'write']],
  ] as const)('%s %s: сначала вход, затем свои лимиты', async (method, path, body, status, expected) => {
    expect((await request(method, path, body, method === 'PATCH' ? ETAG : undefined)).status).toBe(status)
    expect(calls).toEqual(expected)
  })

  it('PATCH проверяет id, затем тело, затем ревизию', async () => {
    expect((await request('PATCH', '/not-a-uuid', {})).status).toBe(404)
    expect((await request('PATCH', `/${ID}`, {})).status).toBe(400)
    expect((await request('PATCH', `/${ID}`, INPUT)).status).toBe(428)
    expect(operations.update).not.toHaveBeenCalled()
  })

  it('поле чужого типа — 400, до записи не доходит', async () => {
    const body = { ...INPUT, shuffleQuestions: true }
    expect((await request('POST', '/', body)).status).toBe(400)
    expect((await request('PATCH', `/${ID}`, body, ETAG)).status).toBe(400)
    expect(operations.create).not.toHaveBeenCalled()
    expect(operations.update).not.toHaveBeenCalled()
  })
})
