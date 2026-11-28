import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiError } from '@/shared'
import { fillBlanksPlayApi } from './fillBlanksPlayApi'

const TOKEN = 'abcdefghijklmnopqrstuv'
const SOURCE = { kind: 'share', token: TOKEN } as const
const RESULT = { percent: 50, grade: null, correctCount: 1, partialCount: 0, totalCount: 2 }

type FetchCall = { url: string; init: RequestInit }
let calls: FetchCall[]

function respondWith(body: unknown, status = 200): void {
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return Promise.resolve(new Response(JSON.stringify(body), { status }))
  })
}

beforeEach(() => {
  calls = []
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fillBlanksPlayApi.finish', () => {
  it('шлёт POST /api/play/<token>/fill-blanks/finish без авторизации, null — пустые пропуски', async () => {
    respondWith({ result: RESULT })
    const input = { version: 'v1', answers: ['Париж', null] }

    const response = await fillBlanksPlayApi.finish(SOURCE, input)

    expect(calls[0]?.url).toBe(`/api/play/${TOKEN}/fill-blanks/finish`)
    expect(calls[0]?.init.method).toBe('POST')
    expect(calls[0]?.init.body).toBe(JSON.stringify(input))
    expect((calls[0]?.init.headers as Record<string, string> | undefined)?.Authorization).toBeUndefined()
    expect(response).toEqual({ result: RESULT })
  })

  it('review разбирается, если сервер его прислал', async () => {
    const review = { blanks: ['Париж', 'Берлин'], results: [true, false] }
    respondWith({ result: RESULT, review })

    const response = await fillBlanksPlayApi.finish(SOURCE, { version: 'v1', answers: ['Париж', 'Лондон'] })

    expect(response.review).toEqual(review)
  })

  it('экранирует токен в пути', async () => {
    respondWith({ result: RESULT })

    await fillBlanksPlayApi.finish({ kind: 'share', token: '../auth' }, { version: 'v1', answers: [] })

    expect(calls[0]?.url).toBe('/api/play/..%2Fauth/fill-blanks/finish')
  })

  it('библиотека: POST /api/library/play/<номер>/fill-blanks/finish', async () => {
    respondWith({ result: RESULT })

    await fillBlanksPlayApi.finish({ kind: 'library', number: 12 }, { version: 'v1', answers: [] })

    expect(calls[0]?.url).toBe('/api/library/play/12/fill-blanks/finish')
    expect(calls[0]?.init.method).toBe('POST')
  })

  it('невалидный ответ отвергается, а 409 пробрасывается как ApiError', async () => {
    respondWith({ result: 'bad' })
    await expect(fillBlanksPlayApi.finish(SOURCE, { version: 'v1', answers: [] })).rejects.toThrow()

    respondWith({ error: 'Version mismatch' }, 409)
    await expect(fillBlanksPlayApi.finish(SOURCE, { version: 'v1', answers: [] })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
    } satisfies Partial<ApiError>)
  })
})
